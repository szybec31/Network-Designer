// Konfiguracja menu projektu. Kafelki z `step` są etapami projektu:
// można je oznaczyć jako wykonane (kliknięcie ikony), a ich stan liczy się do postępu.
//
// path        – ścieżka względem /project/:id/
// globalPath  – ścieżka bezwzględna (np. funkcje w budowie)
// action      – nazwa akcji obsługiwanej w ProjectMenu (np. usunięcie projektu)

export const MENU_SECTIONS = [
  {
    id: "tools",
    title: "menu:other_tools",
    items: [
      { label: "menu:info_lab", icon: "/icons/info.png", path: "info" },
      { label: "menu:ai_lab", icon: "/icons/ai.png", path: "ai" },
      { label: "menu:friend_lab", icon: "/icons/team.png", path: "share" },
      { label: "menu:mod_lab", icon: "/icons/project.png", path: "modification" },
      { label: "menu:del_lab", icon: "/icons/delete.png", action: "delete", button: "menu:del_lab" },
    ],
  },
  {
    id: "discovery",
    title: "menu:info_gather",
    items: [
      { step: "mind", label: "menu:mind", icon: "/icons/mind.png", path: "mind-map" },
      { step: "workgroups", label: "menu:workgroups_lab", icon: "/icons/workgroups.svg", path: "workgroups" },
      { step: "traffic", label: "menu:traffic_lab", icon: "/icons/traffic.svg", path: "traffic" },
      { step: "security", label: "menu:sec_lab", icon: "/icons/security.png", globalPath: "/placeholder" },
      { step: "floor-plan", label: "menu:add_plan_lab", icon: "/icons/floor.png", path: "floor-plan" },
    ],
  },
  {
    id: "logical",
    title: "menu:logical_part",
    items: [
      { step: "logical-diagram", label: "menu:diag_lab", icon: "/icons/diagram.png", path: "logical-diagram" },
      { step: "vlan", label: "menu:vlan_lab", icon: "/icons/vlan.png", path: "vlan" },
      { step: "ipv4", label: "menu:ip_lab", icon: "/icons/ip.png", path: "ipv4-addressing" },
      { step: "wifi", label: "menu:wifi_lab", icon: "/icons/wifi_icon.png", globalPath: "/placeholder" },
    ],
  },
  {
    id: "physical",
    title: "menu:physical_part",
    items: [
      { step: "models", label: "menu:dev_lab", icon: "/icons/storage.png", path: "models" },
      { step: "physical", label: "menu:cable_lab", icon: "/icons/physical_diagram.png", path: "physical" },
      { step: "rack", label: "menu:rack_lab", icon: "/icons/rack.png", globalPath: "/placeholder" },
    ],
  },
  {
    id: "summary",
    title: "menu:summary",
    items: [{ step: "cost", label: "menu:cost_lab", icon: "/icons/coin.png", path: "cost" }],
  },
];

// Etapy projektu (do paska postępu): sekcje, które zawierają kafelki-etapy.
export const PROJECT_STAGES = MENU_SECTIONS.filter((section) => section.items.some((item) => item.step)).map(
  (section) => ({
    id: section.id,
    title: section.title,
    steps: section.items.filter((item) => item.step).map((item) => item.step),
  })
);
