from unittest import mock

from channels.db import database_sync_to_async
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from django.core.cache import cache
from django.test import TransactionTestCase
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from api.addressing import generate_subnets
from api.live.ops import OpError, apply_ops
from api.live.routing import websocket_urlpatterns
from api.models import Building, FloorPlans, Friendship, Projects, ProjectShare, UserModel

PASSWORD = "Haslo123!"


def make_user(username, **extra):
    extra.setdefault("is_active", True)
    return UserModel.objects.create_user(
        username=username, email=f"{username}@example.com", password=PASSWORD, **extra
    )


class AuthenticatedTestCase(APITestCase):
    def setUp(self):
        self.user = make_user("jan")
        self.other = make_user("obcy")
        self.login_as(self.user)

    def login_as(self, user):
        token = RefreshToken.for_user(user).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def make_project(self, user=None, **extra):
        return Projects.objects.create(user=user or self.user, title="Biuro", description="opis", **extra)


class ErrorFormatTests(AuthenticatedTestCase):
    def test_not_authenticated(self):
        self.client.credentials()
        res = self.client.get("/api/projects/")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(set(res.data), {"detail", "code"})

    def test_validation_error_has_fields(self):
        res = self.client.post("/api/projects/", {"title": "x" * 31, "description": ""}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res.data["code"], "validation_error")
        self.assertIn("title", res.data["fields"])


class AuthTests(APITestCase):
    def tearDown(self):
        cache.clear()

    @mock.patch("api.views.auth.send_activation_link")
    def test_register_creates_inactive_user(self, send_mail):
        res = self.client.post("/api/auth/register/",
                               {"username": "nowy", "email": "nowy@example.com", "password": PASSWORD},
                               format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertNotIn("password", res.data)
        self.assertFalse(UserModel.objects.get(username="nowy").is_active)
        self.assertIn("/activate/", send_mail.call_args.args[1])

    @mock.patch("api.views.auth.send_activation_link", side_effect=OSError)
    def test_register_rolls_back_when_mail_fails(self, _):
        res = self.client.post("/api/auth/register/",
                               {"username": "nowy", "email": "nowy@example.com", "password": PASSWORD},
                               format="json")
        self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertFalse(UserModel.objects.filter(username="nowy").exists())

    def test_register_duplicate_and_weak_password(self):
        make_user("jan")
        res = self.client.post("/api/auth/register/",
                               {"username": "jan", "email": "jan@example.com", "password": "slabe"},
                               format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(set(res.data["fields"]), {"username", "email", "password"})

    def test_login_flow_with_2fa(self):
        make_user("jan", code_count=2)
        credentials = {"username": "jan", "password": PASSWORD}

        res = self.client.post("/api/auth/login/", credentials, format="json")
        self.assertIn("access", res.data)

        res = self.client.post("/api/auth/login/", credentials, format="json")
        self.assertEqual(res.data, {"requires_2fa": True})

        res = self.client.post("/api/auth/verify-code/", {"code": "11"}, format="json")
        self.assertIn("access", res.data)
        self.assertEqual(UserModel.objects.get(username="jan").code_count, 0)

    def test_login_errors(self):
        make_user("jan")
        make_user("nieaktywny", is_active=False)
        res = self.client.post("/api/auth/login/", {"username": "jan", "password": "zle"}, format="json")
        self.assertEqual((res.status_code, res.data["code"]), (401, "invalid_credentials"))
        res = self.client.post("/api/auth/login/", {"username": "nieaktywny", "password": PASSWORD}, format="json")
        self.assertEqual((res.status_code, res.data["code"]), (403, "account_inactive"))


class MeTests(AuthenticatedTestCase):
    def test_get_and_patch(self):
        res = self.client.patch("/api/users/me/", {"username": "janek"}, format="json")
        self.assertEqual(res.data["username"], "janek")
        res = self.client.patch("/api/users/me/", {"email": "obcy@example.com"}, format="json")
        self.assertEqual(res.data["fields"]["email"], ["Podany adres e-mail jest już zajęty."])

    def test_password_change(self):
        res = self.client.post("/api/users/me/password/",
                               {"old_password": "zle", "new_password": "Nowe123!x"}, format="json")
        self.assertIn("old_password", res.data["fields"])
        res = self.client.post("/api/users/me/password/",
                               {"old_password": PASSWORD, "new_password": "Nowe123!x"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("Nowe123!x"))


class ProjectTests(AuthenticatedTestCase):
    def test_crud(self):
        res = self.client.post("/api/projects/", {"title": "Biuro", "description": "opis"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        pk = res.data["project_id"]
        self.assertEqual(res.data["user"], self.user.id)

        res = self.client.patch(f"/api/projects/{pk}/", {"title": "Nowy"}, format="json")
        self.assertEqual(res.data["title"], "Nowy")

        self.assertEqual(len(self.client.get("/api/projects/").data), 1)
        self.assertEqual(self.client.delete(f"/api/projects/{pk}/").status_code, status.HTTP_204_NO_CONTENT)

    def test_foreign_project_is_forbidden_everywhere(self):
        pk = self.make_project(user=self.other).pk
        building = Building.objects.create(project_id=Projects.objects.get(pk=pk), name="A")
        urls = [
            f"/api/projects/{pk}/", f"/api/projects/{pk}/cost-estimate/", f"/api/projects/{pk}/vlans/",
            f"/api/projects/{pk}/ipv4/", f"/api/projects/{pk}/topology/", f"/api/projects/{pk}/devices/",
            f"/api/projects/{pk}/ai/", f"/api/projects/{pk}/buildings/",
            f"/api/projects/{pk}/buildings/{building.pk}/floors/",
        ]
        for url in urls:
            with self.subTest(url=url):
                res = self.client.get(url)
                self.assertEqual((res.status_code, res.data["code"]), (403, "project_forbidden"))

        res = self.client.delete(f"/api/projects/{pk}/buildings/{building.pk}/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        res = self.client.post(f"/api/projects/{pk}/steps/toggle/", {"step": "vlan"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(Building.objects.filter(pk=building.pk).exists())

    def test_missing_project(self):
        res = self.client.get("/api/projects/999999/")
        self.assertEqual((res.status_code, res.data["code"]), (404, "project_not_found"))

    def test_toggle_step(self):
        pk = self.make_project().pk
        res = self.client.post(f"/api/projects/{pk}/steps/toggle/", {"step": "vlan"}, format="json")
        self.assertEqual(res.data, {"approved_steps": ["vlan"]})
        res = self.client.post(f"/api/projects/{pk}/steps/toggle/", {"step": "vlan"}, format="json")
        self.assertEqual(res.data, {"approved_steps": []})


class ModuleTests(AuthenticatedTestCase):
    def setUp(self):
        super().setUp()
        self.pk = self.make_project().pk

    def test_put_get_roundtrip(self):
        cases = {
            "cost-estimate": [{"item": "Switch", "quantity": 2, "price": 100, "total": 200}],
            "vlans": [{"id": 10, "work_group": "Biuro", "hosts": 20}],
            "topology": {"devices": [], "connections": [], "zones": [], "notes": []},
        }
        for module, data in cases.items():
            with self.subTest(module=module):
                url = f"/api/projects/{self.pk}/{module}/"
                self.assertEqual(self.client.put(url, data, format="json").data, data)
                self.assertEqual(self.client.get(url).data, data)

    def test_put_rejects_wrong_type(self):
        res = self.client.put(f"/api/projects/{self.pk}/vlans/", {"a": 1}, format="json")
        self.assertEqual(res.data["code"], "invalid_format")

    def test_csv_export(self):
        url = f"/api/projects/{self.pk}/vlans/export/"
        empty = self.client.get(url).content.decode("utf-8-sig")
        self.assertEqual(empty.strip(), "Id,Grupa robocza,Liczba hostów")  # pusta tabela = sam nagłówek
        self.client.put(f"/api/projects/{self.pk}/vlans/", [{"id": 10, "work_group": "Biuro", "hosts": 20}],
                        format="json")
        res = self.client.get(url)
        self.assertEqual(res["Content-Type"], "text/csv; charset=utf-8")
        self.assertIn("Biuro", res.content.decode("utf-8-sig"))

    def test_ipv4(self):
        url = f"/api/projects/{self.pk}/ipv4/"
        res = self.client.post(url, {"network": "192.168.0.0/24",
                                     "subnets": [{"hosts": 10, "vlan": ""}, {"hosts": 100, "vlan": "Biuro"}]},
                               format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data[0]["prefix"], "/25")
        self.assertEqual(res.data[0]["vlan"], "Biuro")
        self.assertEqual(self.client.get(url).data, res.data)
        self.assertIn("192.168.0.128", self.client.get(f"{url}export/").content.decode("utf-8-sig"))

        res = self.client.post(url, {"network": "192.168.0.0/30", "subnets": [{"hosts": 100}]}, format="json")
        self.assertEqual(res.data["code"], "addressing_error")
        res = self.client.post(url, {"network": "abc", "subnets": [{"hosts": 1}]}, format="json")
        self.assertEqual(res.data["code"], "addressing_error")

    def test_devices(self):
        url = f"/api/projects/{self.pk}/devices/"
        res = self.client.post(url, {"name": "Cisco 2960", "shop_url": "", "specs": []}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data[0]["name"], "Cisco 2960")
        self.assertEqual(self.client.delete(f"{url}5/").status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.delete(f"{url}0/").data, [])

    @mock.patch("api.views.ai.OPENROUTER_API_KEY", "klucz")
    @mock.patch("api.views.ai.requests.post")
    def test_ai_upstream_error_is_502(self, post):
        post.return_value.raise_for_status.side_effect = __import__("requests").HTTPError("401")
        res = self.client.post(f"/api/projects/{self.pk}/ai/", {"message": "VLAN?"}, format="json")
        self.assertEqual((res.status_code, res.data["code"]), (502, "ai_error"))


class PhysicalDiagramTests(AuthenticatedTestCase):
    def test_get_includes_floor_and_put_computes_cable_length(self):
        project = self.make_project()
        building = Building.objects.create(project_id=project, name="A")
        floor = FloorPlans.objects.create(building=building, title="Parter", image="UserPlans/plan.png")
        url = f"/api/projects/{project.pk}/floors/{floor.pk}/physical/"

        res = self.client.get(url)
        self.assertEqual(res.data["floor"]["title"], "Parter")
        self.assertEqual(res.data["edges"], [])

        data = {
            "sockets": [{"id": 1, "x": 0, "y": 0}],
            "racks": [{"id": 2, "x": 30, "y": 40}],
            "edges": [{"from": 1, "fromType": "socket", "to": 2, "toType": "rack"}],
            "scale": {"isCalibrated": True, "ratio": 10},
        }
        res = self.client.put(url, data, format="json")
        self.assertEqual(res.data["edges"][0]["length_m"], 5.0)


class FriendTests(AuthenticatedTestCase):
    def test_request_and_accept(self):
        res = self.client.post("/api/friends/requests/", {"username": "obcy"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        self.login_as(self.other)
        pending = self.client.get("/api/friends/requests/").data["incoming"]
        self.assertEqual(pending[0]["username"], "jan")

        res = self.client.post(f"/api/friends/requests/{pending[0]['id']}/", {"action": "accept"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(Friendship.objects.filter(status="accepted").count(), 2)
        self.assertEqual(self.client.get("/api/friends/").data[0]["username"], "jan")

    def test_respond_errors(self):
        res = self.client.post("/api/friends/requests/999999/", {"action": "accept"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        res = self.client.post("/api/friends/requests/1/", {"action": "foo"}, format="json")
        self.assertEqual(res.data["code"], "invalid_action")


class FriendManagementTests(AuthenticatedTestCase):
    def befriend(self, a, b):
        for x, y in ((a, b), (b, a)):
            Friendship.objects.create(from_user=x, to_user=y, status="accepted")

    def test_outgoing_cancel_and_mutual_invite(self):
        self.client.post("/api/friends/requests/", {"username": "obcy"}, format="json")
        outgoing = self.client.get("/api/friends/requests/").data["outgoing"]
        self.assertEqual(outgoing[0]["username"], "obcy")
        self.assertEqual(self.client.delete(f"/api/friends/requests/{outgoing[0]['id']}/").status_code, 204)
        self.assertFalse(Friendship.objects.exists())

        # zaproszenie w drugą stronę = akceptacja
        self.client.post("/api/friends/requests/", {"username": "obcy"}, format="json")
        self.login_as(self.other)
        res = self.client.post("/api/friends/requests/", {"username": "jan"}, format="json")
        self.assertEqual(res.data["status"], "accepted")
        self.assertEqual(Friendship.objects.filter(status="accepted").count(), 2)
        res = self.client.post("/api/friends/requests/", {"username": "jan"}, format="json")
        self.assertEqual(res.data["code"], "friend_already")

    def test_remove_friend_revokes_shares(self):
        self.befriend(self.user, self.other)
        project = self.make_project()
        ProjectShare.objects.create(project=project, user=self.other, shared_by=self.user, role="editor")

        res = self.client.delete(f"/api/friends/{self.other.id}/")
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Friendship.objects.exists())
        self.assertFalse(ProjectShare.objects.exists())
        self.assertEqual(self.client.delete(f"/api/friends/{self.other.id}/").status_code, 404)


class SharingTests(AuthenticatedTestCase):
    """Uprawnienia członków projektu: viewer – odczyt, editor – edycja modułów, zarządzanie – tylko właściciel."""

    def setUp(self):
        super().setUp()
        self.project = self.make_project(vlan=[{"id": 10, "work_group": "Biuro", "hosts": 5}])
        self.pk = self.project.pk
        for a, b in ((self.user, self.other), (self.other, self.user)):
            Friendship.objects.create(from_user=a, to_user=b, status="accepted")

    def share(self, role):
        res = self.client.post(f"/api/projects/{self.pk}/members/", {"username": "obcy", "role": role},
                               format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

    def test_only_friends_and_valid_roles(self):
        stranger = make_user("ktos")
        url = f"/api/projects/{self.pk}/members/"
        res = self.client.post(url, {"username": "ktos", "role": "viewer"}, format="json")
        self.assertEqual(res.data["code"], "member_not_friend")
        res = self.client.post(url, {"username": "obcy", "role": "admin"}, format="json")
        self.assertEqual(res.data["code"], "invalid_role")
        self.share("viewer")
        res = self.client.post(url, {"username": "obcy", "role": "editor"}, format="json")
        self.assertEqual(res.data["code"], "member_exists")
        self.assertIsNotNone(stranger)

    def test_viewer_reads_but_cannot_write(self):
        self.share("viewer")
        self.login_as(self.other)

        projects = self.client.get("/api/projects/").data
        self.assertEqual([(p["project_id"], p["role"], p["owner"]) for p in projects], [(self.pk, "viewer", "jan")])
        self.assertEqual(self.client.get(f"/api/projects/{self.pk}/").data["role"], "viewer")
        self.assertEqual(self.client.get(f"/api/projects/{self.pk}/vlans/").status_code, 200)

        res = self.client.put(f"/api/projects/{self.pk}/vlans/", [], format="json")
        self.assertEqual((res.status_code, res.data["code"]), (403, "project_read_only"))
        res = self.client.post(f"/api/projects/{self.pk}/steps/toggle/", {"step": "vlan"}, format="json")
        self.assertEqual(res.data["code"], "project_read_only")

    def test_editor_writes_modules_but_not_management(self):
        self.share("editor")
        self.login_as(self.other)

        res = self.client.put(f"/api/projects/{self.pk}/vlans/", [], format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(Projects.objects.get(pk=self.pk).live_versions, {"vlan": 1})
        res = self.client.post(f"/api/projects/{self.pk}/buildings/", {"name": "B"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        for method, url, body in [
            ("patch", f"/api/projects/{self.pk}/", {"title": "X"}),
            ("delete", f"/api/projects/{self.pk}/", None),
            ("get", f"/api/projects/{self.pk}/ai/", None),
            ("post", f"/api/projects/{self.pk}/members/", {"username": "jan"}),
            ("patch", f"/api/projects/{self.pk}/members/{self.other.id}/", {"role": "editor"}),
        ]:
            with self.subTest(method=method, url=url):
                res = getattr(self.client, method)(url, body, format="json")
                self.assertEqual((res.status_code, res.data["code"]), (403, "project_owner_only"))

    def test_owner_changes_role_and_member_leaves(self):
        self.share("viewer")
        url = f"/api/projects/{self.pk}/members/{self.other.id}/"
        self.assertEqual(self.client.patch(url, {"role": "editor"}, format="json").data["role"], "editor")
        members = self.client.get(f"/api/projects/{self.pk}/members/").data
        self.assertEqual(members["owner"]["username"], "jan")
        self.assertEqual([m["username"] for m in members["members"]], ["obcy"])

        self.login_as(self.other)
        self.assertEqual(self.client.delete(url).status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.client.get(f"/api/projects/{self.pk}/").data["code"], "project_forbidden")


class LiveOpsTests(APITestCase):
    """Operacje na dokumentach – ten sam zestaw przypadków sprawdza frontend/src/live/ops.test.js."""

    def test_set_del_insert_remove(self):
        doc = {"devices": [{"id": 1, "x": 0}, {"id": 2, "x": 5}], "notes": []}
        ops = [
            {"op": "set", "path": ["devices", {"by": "id", "eq": 2}, "x"], "value": 9},
            {"op": "insert", "path": ["notes"], "index": 0, "value": {"id": "a", "text": "hi"}, "by": "id"},
            {"op": "remove", "path": ["devices"], "by": "id", "eq": 1},
            {"op": "set", "path": ["zones"], "value": []},
            {"op": "del", "path": ["notes", 0, "text"]},
        ]
        result = apply_ops(doc, ops)
        self.assertEqual(result, {"devices": [{"id": 2, "x": 9}], "notes": [{"id": "a"}], "zones": []})
        self.assertEqual(doc["devices"][1]["x"], 5)  # wejście nie jest zmieniane

    def test_missing_targets_are_skipped(self):
        doc = [{"_key": "a", "v": 1}]
        ops = [
            {"op": "set", "path": [{"by": "_key", "eq": "zz"}, "v"], "value": 2},
            {"op": "remove", "path": [], "by": "_key", "eq": "zz"},
            {"op": "set", "path": [5, "v"], "value": 2},
            {"op": "insert", "path": [], "index": 99, "value": {"_key": "a", "v": 7}, "by": "_key"},
        ]
        self.assertEqual(apply_ops(doc, ops), [{"_key": "a", "v": 7}])
        self.assertEqual(apply_ops(doc, [{"op": "set", "path": [], "value": []}]), [])

    def test_invalid_ops(self):
        for ops in ([{"op": "boom"}], [{"op": "set", "path": [True]}], "x", [{"op": "del", "path": []}]):
            with self.subTest(ops=ops), self.assertRaises(OpError):
                apply_ops({}, ops)


class AddressingTests(APITestCase):
    def test_large_network_is_fast_and_correct(self):
        table = generate_subnets("10.0.0.0/8", [{"hosts": 1_000_000}])
        self.assertEqual(table[0]["first_host"], "10.0.0.1")
        self.assertEqual(table[0]["last_host"], "10.15.255.254")


class LiveWebSocketTests(TransactionTestCase):
    """Połączenie ws/live/: uwierzytelnianie, obecność, edycja na żywo, uprawnienia."""

    def setUp(self):
        self.owner = make_user("wlasciciel")
        self.viewer = make_user("gosc")
        self.project = Projects.objects.create(user=self.owner, title="Biuro", description="", vlan=[])
        ProjectShare.objects.create(project=self.project, user=self.viewer, shared_by=self.owner, role="viewer")

    async def connect_raw(self):
        ws = WebsocketCommunicator(URLRouter(websocket_urlpatterns), "/ws/live/")
        connected, _ = await ws.connect()
        self.assertTrue(connected)
        return ws

    async def connect(self, user):
        ws = await self.connect_raw()
        token = await database_sync_to_async(lambda: str(RefreshToken.for_user(user).access_token))()
        await ws.send_json_to({"type": "auth", "token": token})
        self.assertEqual((await ws.receive_json_from())["type"], "ready")
        await ws.send_json_to({"type": "join", "project": self.project.pk})
        return ws

    async def receive_type(self, ws, kind):
        while True:
            message = await ws.receive_json_from(timeout=3)
            if message["type"] == kind:
                return message

    async def test_live_editing_and_permissions(self):
        bad = await self.connect_raw()
        await bad.send_json_to({"type": "auth", "token": "zly"})
        self.assertEqual((await bad.receive_json_from())["code"], "session_expired")
        await bad.disconnect()

        owner = await self.connect(self.owner)
        self.assertEqual((await self.receive_type(owner, "joined"))["role"], "owner")
        viewer = await self.connect(self.viewer)
        self.assertEqual((await self.receive_type(viewer, "joined"))["role"], "viewer")

        # obecność: właściciel widzi gościa, gość dowiaduje się o właścicielu
        self.assertEqual((await self.receive_type(owner, "presence"))["user"]["username"], "gosc")
        self.assertEqual((await self.receive_type(viewer, "presence"))["action"], "here")

        await viewer.send_json_to({"type": "subscribe", "module": "vlan"})
        snap = await self.receive_type(viewer, "snapshot")
        self.assertEqual((snap["data"], snap["version"]), ([], 0))

        row = {"_key": "r1", "id": 10, "work_group": "Biuro", "hosts": 5}
        await owner.send_json_to({"type": "ops", "module": "vlan", "client_id": "c1", "batch": 1,
                                  "ops": [{"op": "insert", "path": [], "index": 0, "value": row, "by": "_key"}]})
        for ws in (owner, viewer):
            message = await self.receive_type(ws, "ops")
            self.assertEqual((message["version"], message["batch"], message["by"]["username"]), (1, 1, "wlasciciel"))

        await viewer.send_json_to({"type": "ops", "module": "vlan", "client_id": "c2", "batch": 1,
                                   "ops": [{"op": "set", "path": [], "value": []}]})
        rejected = await self.receive_type(viewer, "rejected")
        self.assertEqual(rejected["code"], "project_read_only")

        stored = await database_sync_to_async(lambda: Projects.objects.get(pk=self.project.pk).vlan)()
        self.assertEqual(stored, [row])

        await viewer.disconnect()
        self.assertEqual((await self.receive_type(owner, "presence"))["action"], "leave")
        await owner.disconnect()
