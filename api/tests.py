import io
import shutil
import tempfile
from unittest import mock

from PIL import Image

from channels.db import database_sync_to_async
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TransactionTestCase, override_settings
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from api.addressing import generate_subnets
from api.live.documents import LiveError, apply_module_ops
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

    def test_workgroups_roundtrip_and_csv(self):
        url = f"/api/projects/{self.pk}/workgroups/"
        group = {"_key": "k1", "name": "Księgowość", "users": 6, "devices_per_user": 1.5, "shared_devices": 2,
                 "resources": ["erp", "Program płacowy"], "location": "Budynek A, p. 1", "access": "wired",
                 "sensitivity": "confidential", "priority": "high", "notes": ""}
        self.assertEqual(self.client.put(url, [group], format="json").data, [group])
        self.assertEqual(self.client.get(url).data, [group])
        csv = self.client.get(f"{url}export/").content.decode("utf-8-sig")
        self.assertIn('Księgowość,6,1.5,2,11,"System ERP / księgowy, Program płacowy"', csv)
        self.assertIn("Poufne,Wysoki", csv)

    def test_mindmap_roundtrip(self):
        url = f"/api/projects/{self.pk}/mindmap/"
        self.assertEqual(self.client.get(url).data, {})
        data = {"nodes": [{"id": "root", "parent": None, "text": "Biuro", "x": 0, "y": 0},
                          {"id": "n1", "parent": "root", "text": "Ilu pracowników?", "x": 240, "y": 0,
                           "kind": "question"}]}
        self.assertEqual(self.client.put(url, data, format="json").data, data)
        self.assertEqual(self.client.get(url).data, data)
        self.assertEqual(self.client.put(url, [], format="json").data["code"], "invalid_format")

    def test_traffic_roundtrip(self):
        url = f"/api/projects/{self.pk}/traffic/"
        self.assertEqual(self.client.get(url).data, {})
        data = {"settings": {"concurrency": 60, "growth": 30, "utilization": 70},
                "profiles": {"erp": {"dest": "server", "down": 400, "up": 150, "basis": "user"}},
                "groups": {"g1": {"concurrency": 80}}}
        self.assertEqual(self.client.put(url, data, format="json").data, data)
        self.assertEqual(self.client.get(url).data, data)
        self.assertEqual(self.client.put(url, [], format="json").data["code"], "invalid_format")

    def test_currency_roundtrip_and_cost_csv(self):
        url = f"/api/projects/{self.pk}/currency/"
        self.assertEqual(self.client.get(url).data, {})
        settings_ = {"display": "EUR", "rates": {"EUR": 4.25, "USD": 3.9}, "date": "2026-12-21", "source": "manual"}
        self.assertEqual(self.client.put(url, settings_, format="json").data, settings_)
        self.assertEqual(self.client.put(url, [1], format="json").data["code"], "invalid_format")

        cost = f"/api/projects/{self.pk}/cost-estimate/"
        self.client.put(cost, [{"item": "Switch", "quantity": "2", "price": "100", "currency": "EUR", "total": 200},
                               {"item": "Kabel", "quantity": "1", "price": "5", "total": 5}], format="json")
        csv = self.client.get(f"{cost}export/").content.decode("utf-8-sig")
        self.assertIn("Nazwa,Liczba,Koszt,Waluta,Suma", csv)
        self.assertIn("Switch,2,100,EUR,200", csv)
        self.assertIn("Kabel,1,5,PLN,5", csv)  # wiersze bez waluty to złotówki

    def test_exchange_rates(self):
        from unittest import mock
        from django.core.cache import cache
        import requests as http

        cache.delete("nbp_rates")
        table = [{"effectiveDate": "2026-12-21", "rates": [
            {"code": "USD", "mid": 3.91}, {"code": "EUR", "mid": 4.26}, {"code": "CHF", "mid": 4.5}]}]
        with mock.patch("api.views.modules.requests.get") as get:
            get.return_value.json.return_value = table
            get.return_value.raise_for_status.return_value = None
            res = self.client.get("/api/exchange-rates/")
            self.assertEqual(res.data, {"rates": {"USD": 3.91, "EUR": 4.26}, "date": "2026-12-21", "source": "NBP"})
            self.client.get("/api/exchange-rates/")
            self.assertEqual(get.call_count, 1)  # drugi raz z pamięci podręcznej

        cache.delete("nbp_rates")
        with mock.patch("api.views.modules.requests.get", side_effect=http.ConnectionError):
            res = self.client.get("/api/exchange-rates/")
        self.assertEqual(res.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertEqual(res.data["code"], "rates_unavailable")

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


def png_upload(width=40, height=20, name="plan.png"):
    buffer = io.BytesIO()
    Image.new("RGB", (width, height), "white").save(buffer, "PNG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")


class BuildingTests(AuthenticatedTestCase):
    def setUp(self):
        super().setUp()
        self.media = tempfile.mkdtemp()
        self.override = override_settings(MEDIA_ROOT=self.media)
        self.override.enable()
        self.project = self.make_project()
        self.url = f"/api/projects/{self.project.pk}/buildings/"

    def tearDown(self):
        self.override.disable()
        shutil.rmtree(self.media, ignore_errors=True)
        super().tearDown()

    def test_building_crud_and_floor_order(self):
        res = self.client.post(self.url, {"name": "A", "description": "Biurowiec"}, format="json")
        bid = res.data["building_id"]
        self.assertEqual(res.data["description"], "Biurowiec")
        self.assertEqual(self.client.post(self.url, {"name": ""}, format="json").status_code, 400)

        floors = f"{self.url}{bid}/floors/"
        first = self.client.post(floors, {"title": "Piętro 1", "level": 1, "image": png_upload()}, format="multipart")
        self.assertEqual((first.data["image_width"], first.data["image_height"]), (40, 20))
        self.client.post(floors, {"title": "Parter", "level": 0, "image": png_upload()}, format="multipart")

        res = self.client.patch(f"{self.url}{bid}/", {"name": "Budynek A"}, format="json")
        self.assertEqual(res.data["name"], "Budynek A")
        listing = self.client.get(self.url).data[0]
        self.assertEqual([f["title"] for f in listing["floors"]], ["Parter", "Piętro 1"])
        self.assertNotIn("physical", listing["floors"][0])

    def test_floor_scale_and_image_replacement(self):
        building = Building.objects.create(project_id=self.project, name="A")
        base = f"{self.url}{building.pk}/floors/"
        fid = self.client.post(base, {"title": "Parter", "image": png_upload()}, format="multipart").data["floor_id"]
        url = f"{base}{fid}/"

        res = self.client.patch(url, {"scale": {"points": [[0, 0], [30, 40]], "distance_m": 10}}, format="json")
        self.assertEqual(res.data["scale"]["px_per_m"], 5.0)
        res = self.client.patch(url, {"scale": {"points": [[0, 0], [0, 0]], "distance_m": 10}}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.patch(url, {"title": "Parter A", "level": -1}, format="json")
        self.assertEqual((res.data["title"], res.data["level"], res.data["scale"]["px_per_m"]), ("Parter A", -1, 5.0))

        old_name = FloorPlans.objects.get(pk=fid).image.name
        res = self.client.patch(url, {"image": png_upload(100, 50)}, format="multipart")
        self.assertEqual((res.data["image_width"], res.data["scale"]), (100, None))
        storage = FloorPlans.objects.get(pk=fid).image.storage
        self.assertFalse(storage.exists(old_name))

    def test_viewer_cannot_edit(self):
        building = Building.objects.create(project_id=self.project, name="A")
        ProjectShare.objects.create(project=self.project, user=self.other, shared_by=self.user, role="viewer")
        self.login_as(self.other)
        self.assertEqual(len(self.client.get(self.url).data), 1)
        res = self.client.patch(f"{self.url}{building.pk}/", {"name": "X"}, format="json")
        self.assertEqual(res.status_code, 403)


class PhysicalDiagramTests(AuthenticatedTestCase):
    def setUp(self):
        super().setUp()
        self.project = self.make_project()
        building = Building.objects.create(project_id=self.project, name="A")
        self.floor = FloorPlans.objects.create(building=building, title="Parter", image="UserPlans/brak.png")
        self.url = f"/api/projects/{self.project.pk}/floors/{self.floor.pk}/physical/"

    def test_rest_roundtrip_uses_live_versions(self):
        self.assertEqual(self.client.get(self.url).data, {})
        data = {"version": 2, "items": [{"id": "r1", "kind": "rack", "x": 10, "y": 20}], "routes": [], "cables": []}
        self.assertEqual(self.client.put(self.url, data, format="json").data, data)
        self.assertEqual(self.client.get(self.url).data, data)
        module = f"physical:{self.floor.pk}"
        self.assertEqual(Projects.objects.get(pk=self.project.pk).live_versions, {module: 1})
        self.assertEqual(self.client.put(self.url, [], format="json").data["code"], "invalid_format")

    def test_live_ops_on_floor_document(self):
        module = f"physical:{self.floor.pk}"
        ops = [{"op": "set", "path": ["items"], "value": [{"id": "o1", "kind": "outlet", "x": 1, "y": 2}]}]
        self.assertEqual(apply_module_ops(self.project.pk, module, ops, self.user), 1)
        self.assertEqual(FloorPlans.objects.get(pk=self.floor.pk).physical["items"][0]["id"], "o1")

        other_floor = FloorPlans.objects.create(
            building=Building.objects.create(project_id=self.make_project(user=self.other), name="B"),
            title="Obce", image="UserPlans/x.png")
        for bad in (f"physical:{other_floor.pk}", "physical:abc", "walls:1"):
            with self.subTest(module=bad), self.assertRaises(LiveError):
                apply_module_ops(self.project.pk, bad, ops, self.user)

    def test_viewer_cannot_write(self):
        ProjectShare.objects.create(project=self.project, user=self.other, shared_by=self.user, role="viewer")
        self.login_as(self.other)
        self.assertEqual(self.client.get(self.url).status_code, 200)
        self.assertEqual(self.client.put(self.url, {"items": []}, format="json").status_code, 403)
        with self.assertRaises(LiveError):
            apply_module_ops(self.project.pk, f"physical:{self.floor.pk}", [], self.other)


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
