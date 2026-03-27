import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  ClipboardList,
  Factory,
  LogIn,
  Moon,
  Pencil,
  Settings,
  Sun,
  Sunset,
  CheckCircle2,
  PackageCheck,
  Trash2,
} from "lucide-react";

const MACHINE_OPTIONS = ["DF6 No. 1", "DF6 No. 2"] as const;
const SHIFT_OPTIONS = [
  { id: "de", label: "Délelőtt", icon: Sun },
  { id: "du", label: "Délután", icon: Sunset },
  { id: "ej", label: "Éjszaka", icon: Moon },
] as const;

type Machine = (typeof MACHINE_OPTIONS)[number];
type ShiftLabel = (typeof SHIFT_OPTIONS)[number]["label"];
type ActiveTab = "packing" | "reports" | "settings";
type ReportView = "shift" | "item";
type MachineFilter = Machine | "all";

type Item = {
  id: string;
  product: string;
  lot: string;
  po: string;
  machine: Machine;
  palletsTarget: number;
  completedPallets: number;
  partialBoxes: number;
  closed: boolean;
  closedAt?: string;
};

type ShiftReport = {
  id: string;
  itemId: string;
  itemName: string;
  lot: string;
  po: string;
  machine: Machine;
  shift: ShiftLabel;
  operator: string;
  completedPallets: number;
  partialBoxes: number;
  totalBoxes: number;
  createdAt: string;
};

type NewItemForm = {
  product: string;
  lot: string;
  po: string;
  machine: Machine;
  palletsTarget: number;
};

const initialItems: Item[] = [
  {
    id: "1",
    product: "Mono filter 7.72 x 108 mm",
    lot: "LOT-2026-001",
    po: "PO-45001",
    machine: "DF6 No. 1",
    palletsTarget: 76,
    completedPallets: 31,
    partialBoxes: 12,
    closed: false,
  },
  {
    id: "2",
    product: "Mono filter 7.72 x 108 mm",
    lot: "LOT-2026-002",
    po: "PO-45002",
    machine: "DF6 No. 2",
    palletsTarget: 76,
    completedPallets: 76,
    partialBoxes: 0,
    closed: true,
    closedAt: "2026. 03. 27. 12:30",
  },
];

const initialReports: ShiftReport[] = [
  {
    id: "r1",
    itemId: "1",
    itemName: "Mono filter 7.72 x 108 mm",
    lot: "LOT-2026-001",
    po: "PO-45001",
    machine: "DF6 No. 1",
    shift: "Délelőtt",
    operator: "",
    completedPallets: 31,
    partialBoxes: 12,
    totalBoxes: 31 * 30 + 12,
    createdAt: "2026. 03. 27. 08:15",
  },
];

function nowText(): string {
  return new Intl.DateTimeFormat("hu-HU", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

function todayText(): string {
  return new Intl.DateTimeFormat("hu-HU", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function parseWholeNumber(value: string): number | null {
  if (value.trim() === "") return 0;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return null;
  return parsed;
}

function validateShiftCloseInput(params: {
  input: string;
  currentPartialBoxes: number;
  boxesPerPallet: number;
}): string | null {
  const parsed = parseWholeNumber(params.input);
  if (parsed === null) return "Egész számot adj meg.";
  if (parsed < 0) return "Negatív szám nem adható meg.";
  if (parsed >= params.boxesPerPallet) {
    return `Egy raklapon legfeljebb ${params.boxesPerPallet - 1} doboz lehet félkészen.`;
  }
  if (params.currentPartialBoxes + parsed > params.boxesPerPallet) {
    return `Túl sok doboz. Ehhez a raklaphoz már csak ${params.boxesPerPallet - params.currentPartialBoxes} doboz adható.`;
  }
  return null;
}

function canFinishPartialPallet(item: Item | null, input: string, boxesPerPallet: number): boolean {
  if (!item || item.closed) return false;
  if (item.partialBoxes <= 0) return false;
  const parsed = parseWholeNumber(input);
  if (parsed === null || parsed < 0) return false;
  if (item.completedPallets >= item.palletsTarget) return false;
  return item.partialBoxes + parsed === boxesPerPallet;
}

function canCloseFullPallet(item: Item | null): boolean {
  if (!item) return false;
  if (item.closed) return false;
  if (item.partialBoxes > 0) return false;
  return item.completedPallets < item.palletsTarget;
}

function runTests(): void {
  console.assert(parseWholeNumber("") === 0, "Empty input should be 0");
  console.assert(parseWholeNumber("4") === 4, "Whole number should parse");
  console.assert(parseWholeNumber("4.5") === null, "Decimal should be invalid");
  console.assert(
    validateShiftCloseInput({ input: "26", currentPartialBoxes: 18, boxesPerPallet: 30 }) !== null,
    "Too many boxes should be rejected"
  );
  console.assert(
    validateShiftCloseInput({ input: "34", currentPartialBoxes: 0, boxesPerPallet: 30 }) !== null,
    "34 boxes should be rejected"
  );
  console.assert(
    validateShiftCloseInput({ input: "4", currentPartialBoxes: 12, boxesPerPallet: 30 }) === null,
    "4 more boxes after 12 should be valid"
  );
  console.assert(canFinishPartialPallet(initialItems[0], "18", 30) === true, "12 + 18 should close pallet");
}

runTests();

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-3xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</div>;
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="text-sm font-semibold text-slate-700">{children}</label>;
}

export default function ProfilterRaklapApp() {
  const [loggedInShift, setLoggedInShift] = useState<ShiftLabel | "">("");
  const [operatorName, setOperatorName] = useState("");
  const [boxesPerPallet, setBoxesPerPallet] = useState(30);
  const [activeTab, setActiveTab] = useState<ActiveTab>("packing");
  const [reportView, setReportView] = useState<ReportView>("shift");
  const [reportMachineFilter, setReportMachineFilter] = useState<MachineFilter>("all");
  const [items, setItems] = useState<Item[]>(initialItems);
  const [activeItemId, setActiveItemId] = useState<string>(
    initialItems.find((item) => !item.closed)?.id || initialItems[0]?.id || ""
  );
  const [partialInput, setPartialInput] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [selectedShiftReportId, setSelectedShiftReportId] = useState("");
  const [selectedItemReportId, setSelectedItemReportId] = useState("");
  const [newItem, setNewItem] = useState<NewItemForm>({
    product: "",
    lot: "",
    po: "",
    machine: "DF6 No. 1",
    palletsTarget: 76,
  });
  const [shiftReports, setShiftReports] = useState<ShiftReport[]>(initialReports);

  const activeItem = useMemo<Item | null>(() => items.find((item) => item.id === activeItemId) || null, [items, activeItemId]);
  const openItems = useMemo(() => items.filter((item) => !item.closed), [items]);
  const closedItems = useMemo(() => items.filter((item) => item.closed), [items]);

  const filteredShiftReports = useMemo(() => {
    if (reportMachineFilter === "all") return shiftReports;
    return shiftReports.filter((report) => report.machine === reportMachineFilter);
  }, [reportMachineFilter, shiftReports]);

  const filteredClosedItems = useMemo(() => {
    if (reportMachineFilter === "all") return closedItems;
    return closedItems.filter((item) => item.machine === reportMachineFilter);
  }, [closedItems, reportMachineFilter]);

  const selectedShiftReport =
    filteredShiftReports.find((report) => report.id === selectedShiftReportId) || filteredShiftReports[0] || null;

  const selectedItemReport =
    filteredClosedItems.find((item) => item.id === selectedItemReportId) || filteredClosedItems[0] || null;

  const reportsForSelectedItem = useMemo(
    () => shiftReports.filter((report) => report.itemId === selectedItemReport?.id),
    [selectedItemReport, shiftReports]
  );

  const currentPalletNumber = activeItem ? Math.min(activeItem.completedPallets + 1, activeItem.palletsTarget) : 1;
  const partialBoxes = activeItem?.partialBoxes || 0;
  const hasPartial = partialBoxes > 0;
  const remainingBoxes = Math.max(boxesPerPallet - partialBoxes, 0);
  const itemFinished = !!activeItem && activeItem.completedPallets >= activeItem.palletsTarget;
  const palletsProgressText = activeItem ? `${activeItem.completedPallets}/${activeItem.palletsTarget}` : "0/0";

  const resetError = () => setErrorMessage("");

  const loginShift = (shiftLabel: ShiftLabel) => {
    setLoggedInShift(shiftLabel);
    setActiveTab("packing");
    setPartialInput("");
    resetError();
  };

  const saveShiftReport = (item: Item, partialValue: number) => {
    if (!loggedInShift) return;

    const report: ShiftReport = {
      id: makeId(),
      itemId: item.id,
      itemName: item.product,
      lot: item.lot,
      po: item.po,
      machine: item.machine,
      shift: loggedInShift,
      operator: operatorName,
      completedPallets: item.completedPallets,
      partialBoxes: partialValue,
      totalBoxes: item.completedPallets * boxesPerPallet + partialValue,
      createdAt: nowText(),
    };

    setShiftReports((prev) => [report, ...prev]);
    setSelectedShiftReportId(report.id);
  };

  const closeCurrentPallet = () => {
    if (!activeItem) return;
    if (!canCloseFullPallet(activeItem)) {
      setErrorMessage("A raklap csak akkor zárható, ha nincs félkész doboz és a tétel még nincs kész.");
      return;
    }

    resetError();
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== activeItem.id) return item;
        const nextCompleted = Math.min(item.completedPallets + 1, item.palletsTarget);
        return {
          ...item,
          completedPallets: nextCompleted,
          partialBoxes: 0,
          closed: nextCompleted >= item.palletsTarget,
          closedAt: nextCompleted >= item.palletsTarget ? nowText() : item.closedAt,
        };
      })
    );
  };

  const finishPartialPallet = () => {
    if (!activeItem) return;
    if (!canFinishPartialPallet(activeItem, partialInput, boxesPerPallet)) {
      setErrorMessage(`A raklap csak akkor zárható, ha pontosan ${boxesPerPallet} doboz jön ki.`);
      return;
    }

    resetError();
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== activeItem.id) return item;
        const nextCompleted = Math.min(item.completedPallets + 1, item.palletsTarget);
        return {
          ...item,
          completedPallets: nextCompleted,
          partialBoxes: 0,
          closed: nextCompleted >= item.palletsTarget,
          closedAt: nextCompleted >= item.palletsTarget ? nowText() : item.closedAt,
        };
      })
    );
    setPartialInput("");
  };

  const endShift = () => {
    if (!activeItem || !loggedInShift) return;

    const validationError = validateShiftCloseInput({
      input: partialInput,
      currentPartialBoxes: activeItem.partialBoxes,
      boxesPerPallet,
    });

    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    const value = parseWholeNumber(partialInput) ?? 0;
    const totalAfter = activeItem.partialBoxes + value;

    resetError();

    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== activeItem.id) return item;

        if (totalAfter === boxesPerPallet) {
          const nextCompleted = Math.min(item.completedPallets + 1, item.palletsTarget);
          return {
            ...item,
            completedPallets: nextCompleted,
            partialBoxes: 0,
            closed: nextCompleted >= item.palletsTarget,
            closedAt: nextCompleted >= item.palletsTarget ? nowText() : item.closedAt,
          };
        }

        return {
          ...item,
          partialBoxes: totalAfter,
        };
      })
    );

    saveShiftReport(activeItem, value);
    setLoggedInShift("");
    setOperatorName("");
    setPartialInput("");
    setActiveTab("reports");
    setReportView("shift");
  };

  const deleteShiftReport = (reportId: string) => {
    setShiftReports((prev) => prev.filter((report) => report.id !== reportId));
    if (selectedShiftReportId === reportId) {
      setSelectedShiftReportId("");
    }
  };

  const deleteItemReport = (itemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== itemId));
    setShiftReports((prev) => prev.filter((report) => report.itemId !== itemId));
    if (selectedItemReportId === itemId) {
      setSelectedItemReportId("");
    }
    if (activeItemId === itemId) {
      const nextOpen = items.find((item) => item.id !== itemId && !item.closed);
      setActiveItemId(nextOpen?.id || "");
    }
  };

  const createItem = () => {
    if (!newItem.product.trim() || !newItem.lot.trim() || !newItem.po.trim()) {
      setErrorMessage("Az új tételhez a termék, LOT és PO mező kötelező.");
      return;
    }

    resetError();
    const created: Item = {
      id: makeId(),
      product: newItem.product.trim(),
      lot: newItem.lot.trim(),
      po: newItem.po.trim(),
      machine: newItem.machine,
      palletsTarget: Math.max(Number(newItem.palletsTarget) || 0, 1),
      completedPallets: 0,
      partialBoxes: 0,
      closed: false,
    };

    setItems((prev) => [created, ...prev]);
    setActiveItemId(created.id);
    setNewItem({
      product: "",
      lot: "",
      po: "",
      machine: "DF6 No. 1",
      palletsTarget: 76,
    });
  };

  const updateActiveItem = <K extends keyof Item>(field: K, value: Item[K]) => {
    if (!activeItem) return;

    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== activeItem.id) return item;
        const updated = { ...item, [field]: value } as Item;
        if (updated.completedPallets >= updated.palletsTarget) {
          updated.completedPallets = Math.min(updated.completedPallets, updated.palletsTarget);
          updated.closed = true;
        } else {
          updated.closed = false;
        }
        return updated;
      })
    );
  };

  if (!loggedInShift) {
    return (
      <div className="min-h-screen bg-slate-100 p-3 md:p-4">
        <div className="mx-auto max-w-6xl">
          <Panel className="p-4 md:p-6">
            <div className="grid gap-4 md:grid-cols-[1.1fr_1fr]">
              <div className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
                <div className="text-3xl font-black tracking-tight text-slate-900">Profilter Technology</div>
                <div className="mt-1 text-sm text-slate-500">Raklap és dobozkövető rendszer androidos tablet kijelzőre</div>

                <div className="mt-5 rounded-2xl bg-slate-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Aktív tétel</div>
                  <div className="mt-2 text-xl font-black text-slate-900">{activeItem?.product || "Nincs kiválasztva"}</div>
                  <div className="mt-2 text-sm text-slate-600">LOT: {activeItem?.lot || "-"}</div>
                  <div className="text-sm text-slate-600">PO: {activeItem?.po || "-"}</div>
                  <div className="text-sm text-slate-600">Gép: {activeItem?.machine || "-"}</div>
                </div>

                <div className="mt-5 space-y-3">
                  <div>
                    <FieldLabel>Név megadása opcionális</FieldLabel>
                    <input
                      value={operatorName}
                      onChange={(e) => setOperatorName(e.target.value)}
                      placeholder="pl. Zoli"
                      className="mt-2 h-12 w-full rounded-2xl border border-slate-300 px-4 text-base outline-none focus:border-slate-500"
                    />
                  </div>

                  <div>
                    <FieldLabel>Aktív vagy korábban szüneteltetett tétel</FieldLabel>
                    <select
                      value={activeItemId}
                      onChange={(e) => setActiveItemId(e.target.value)}
                      className="mt-2 h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 text-base outline-none focus:border-slate-500"
                    >
                      {openItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.product} | {item.lot} | {item.machine}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl bg-slate-900 p-5 text-white">
                <div className="mb-4 flex items-center gap-2 text-2xl font-black">
                  <LogIn className="h-7 w-7" /> Műszak belépés
                </div>
                <div className="grid gap-3">
                  {SHIFT_OPTIONS.map((shift) => {
                    const Icon = shift.icon;
                    return (
                      <button
                        key={shift.id}
                        onClick={() => loginShift(shift.label)}
                        className="flex h-20 items-center justify-start gap-4 rounded-3xl bg-white/10 px-5 text-2xl font-black transition hover:bg-white/20"
                      >
                        <Icon className="h-8 w-8" />
                        {shift.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 p-2 md:p-3">
      <div className="mx-auto max-w-7xl space-y-3">
        {errorMessage && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-base font-semibold text-red-700">
            Hiba: {errorMessage}
          </div>
        )}

        <div className="grid grid-cols-3 rounded-2xl bg-white p-2 shadow-sm">
          {[
            { key: "packing", label: "Csomagoló oldal", icon: Boxes },
            { key: "reports", label: "Riportok", icon: ClipboardList },
            { key: "settings", label: "Beállító oldal", icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as ActiveTab)}
                className={`rounded-xl py-3 text-base font-semibold ${active ? "bg-slate-900 text-white" : "text-slate-700"}`}
              >
                <span className="inline-flex items-center justify-center gap-2">
                  <Icon className="h-4 w-4" /> {tab.label}
                </span>
              </button>
            );
          })}
        </div>

        {activeTab === "packing" && (
          <div className="grid gap-3 xl:grid-cols-[1fr_1.1fr_0.95fr]">
            <Panel className="p-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bejelentkezve</div>
                    <div className="text-xl font-black text-slate-900">{loggedInShift}</div>
                  </div>
                  <span className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700">
                    {operatorName || "Név nélkül"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <div className="text-xs text-slate-500">Mit gyártunk</div>
                    <div className="text-lg font-black text-slate-900">{activeItem?.product || "-"}</div>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <div className="text-xs text-slate-500">Gép</div>
                    <div className="text-lg font-black text-slate-900">{activeItem?.machine || "-"}</div>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <div className="text-xs text-slate-500">LOT</div>
                    <div className="text-lg font-black text-slate-900">{activeItem?.lot || "-"}</div>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <div className="text-xs text-slate-500">PO</div>
                    <div className="text-lg font-black text-slate-900">{activeItem?.po || "-"}</div>
                  </div>
                </div>
              </div>
            </Panel>

            <Panel className="p-4 text-center">
              <div className="space-y-3">
                <div className="rounded-3xl bg-slate-900 p-6 text-white">
                  <div className="text-sm font-semibold uppercase tracking-wide text-slate-300">Aktuális raklap</div>
                  <div className="mt-2 text-7xl font-black leading-none">{currentPalletNumber}</div>
                  <div className="mt-3 text-xl font-semibold">{palletsProgressText} kész raklap</div>
                  {itemFinished && (
                    <div className="mt-3 rounded-2xl bg-emerald-500/20 p-3 text-lg font-black text-emerald-100">
                      A tétel befejeződött.
                    </div>
                  )}
                </div>

                {hasPartial ? (
                  <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5">
                    <div className="flex items-center justify-center gap-2 text-amber-800">
                      <AlertTriangle className="h-6 w-6" />
                      <span className="text-2xl font-black">Félkész raklap</span>
                    </div>
                    <div className="mt-3 text-lg text-slate-700">Előző műszak ennyivel hagyta itt:</div>
                    <div className="mt-1 text-4xl font-black text-slate-900">{partialBoxes} doboz</div>
                    <div className="mt-2 text-lg text-slate-700">Neked még kell: <span className="font-black">{remainingBoxes} doboz</span></div>

                    <div className="mt-4">
                      <FieldLabel>Most hány dobozt csináltál?</FieldLabel>
                      <input
                        value={partialInput}
                        onChange={(e) => {
                          setPartialInput(e.target.value);
                          resetError();
                        }}
                        placeholder="0"
                        className="mt-2 h-20 w-full rounded-3xl border border-slate-300 bg-white px-4 text-center text-4xl font-black outline-none focus:border-slate-500"
                      />
                    </div>

                    <button
                      onClick={finishPartialPallet}
                      disabled={!canFinishPartialPallet(activeItem, partialInput, boxesPerPallet)}
                      className="mt-4 flex h-24 w-full items-center justify-center gap-2 rounded-3xl bg-slate-900 text-3xl font-black text-white disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      <CheckCircle2 className="h-7 w-7" /> {currentPalletNumber}. raklap kész
                    </button>
                  </div>
                ) : (
                  <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5">
                    <div className="text-2xl font-black text-emerald-800">Teljes raklapos mód</div>
                    <div className="mt-2 text-lg text-slate-700">Itt csak akkor kell nyomni, ha egy teljes raklap elkészült.</div>
                    <button
                      onClick={closeCurrentPallet}
                      disabled={!canCloseFullPallet(activeItem)}
                      className="mt-5 flex h-28 w-full items-center justify-center gap-3 rounded-3xl bg-slate-900 text-4xl font-black text-white disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      <PackageCheck className="h-8 w-8" /> {currentPalletNumber}. raklap kész
                    </button>
                  </div>
                )}
              </div>
            </Panel>

            <Panel className="p-4">
              <div className="space-y-3">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="text-sm font-semibold text-slate-600">Műszak lezárás</div>
                  <div className="mt-2 text-sm text-slate-500">
                    Ha nem egész raklapnál álltok meg, ide írd be, hogy ebben a műszakban hány dobozt csináltatok. Hibás szám vagy túllépés esetén a műszak nem zárható le.
                  </div>
                  <div className="mt-3">
                    <FieldLabel>Doboz ebben a műszakban</FieldLabel>
                    <input
                      value={partialInput}
                      onChange={(e) => {
                        setPartialInput(e.target.value);
                        resetError();
                      }}
                      placeholder="0"
                      className="mt-2 h-20 w-full rounded-3xl border border-slate-300 bg-white px-4 text-center text-4xl font-black outline-none focus:border-slate-500"
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="text-sm text-slate-500">Mai dátum</div>
                  <div className="mt-1 text-lg font-black text-slate-900">{todayText()}</div>
                </div>

                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="text-sm text-slate-500">Állapot</div>
                  <div className="mt-1 text-2xl font-black text-slate-900">{palletsProgressText} raklap</div>
                  <div className="text-base text-slate-600">Folyamatban: {currentPalletNumber}. raklap</div>
                </div>

                <button onClick={endShift} className="mt-2 h-20 w-full rounded-3xl bg-slate-900 text-3xl font-black text-white">
                  Műszak vége
                </button>
              </div>
            </Panel>
          </div>
        )}

        {activeTab === "reports" && (
          <Panel className="p-4">
            <div className="space-y-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="text-2xl font-black text-slate-900">Riportok</div>
                <div className="flex flex-col gap-3 md:flex-row">
                  <select
                    value={reportView}
                    onChange={(e) => setReportView(e.target.value as ReportView)}
                    className="h-12 rounded-2xl border border-slate-300 bg-white px-4"
                  >
                    <option value="shift">Műszak riport</option>
                    <option value="item">Tétel riport</option>
                  </select>

                  <select
                    value={reportMachineFilter}
                    onChange={(e) => setReportMachineFilter(e.target.value as MachineFilter)}
                    className="h-12 rounded-2xl border border-slate-300 bg-white px-4"
                  >
                    <option value="all">Minden gép</option>
                    {MACHINE_OPTIONS.map((machine) => (
                      <option key={machine} value={machine}>{machine}</option>
                    ))}
                  </select>
                </div>
              </div>

              {reportView === "shift" ? (
                <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
                  <div className="space-y-2">
                    {filteredShiftReports.length === 0 ? (
                      <div className="rounded-2xl bg-slate-50 p-4 text-slate-500">Még nincs lezárt műszak riport.</div>
                    ) : (
                      filteredShiftReports.map((report) => (
                        <div key={report.id} className={`rounded-2xl border p-4 ${selectedShiftReport?.id === report.id ? "border-slate-900 bg-slate-50" : "border-slate-200 bg-white"}`}>
                          <button onClick={() => setSelectedShiftReportId(report.id)} className="w-full text-left">
                            <div className="flex items-center justify-between gap-3">
                              <div className="text-sm font-semibold text-slate-500">{report.createdAt}</div>
                              <span className="rounded-xl border border-slate-300 px-2 py-1 text-xs font-semibold">{report.shift}</span>
                            </div>
                            <div className="mt-2 text-lg font-black text-slate-900">{report.itemName}</div>
                            <div className="text-sm text-slate-600">{report.machine}</div>
                            <div className="mt-1 text-sm text-slate-600">Összes doboz: {report.totalBoxes}</div>
                            {report.partialBoxes > 0 && (
                              <div className="mt-2 text-sm font-bold text-red-700">Félkész átadás: {report.partialBoxes} doboz</div>
                            )}
                          </button>
                          <button
                            onClick={() => deleteShiftReport(report.id)}
                            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700"
                          >
                            <Trash2 className="h-4 w-4" /> Törlés
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="rounded-3xl bg-slate-50 p-5">
                    {selectedShiftReport ? (
                      <div className="space-y-3">
                        <div className="text-2xl font-black text-slate-900">Műszak riport részletek</div>
                        <div className="grid gap-3 md:grid-cols-2">
                          {[
                            ["Dátum / idő", selectedShiftReport.createdAt],
                            ["Műszak", selectedShiftReport.shift],
                            ["Tétel", selectedShiftReport.itemName],
                            ["Gép", selectedShiftReport.machine],
                            ["LOT", selectedShiftReport.lot],
                            ["PO", selectedShiftReport.po],
                            ["Kész raklapok", String(selectedShiftReport.completedPallets)],
                            ["Összes doboz", String(selectedShiftReport.totalBoxes)],
                            ["Félkész doboz", String(selectedShiftReport.partialBoxes)],
                          ].map(([label, value]) => (
                            <div key={label} className="rounded-2xl bg-white p-4">
                              <div className="text-xs text-slate-500">{label}</div>
                              <div className={`text-lg font-black ${label === "Félkész doboz" && selectedShiftReport.partialBoxes > 0 ? "text-red-700" : "text-slate-900"}`}>{value}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-slate-500">Nincs kiválasztott műszak riport.</div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
                  <div className="space-y-2">
                    {filteredClosedItems.length === 0 ? (
                      <div className="rounded-2xl bg-slate-50 p-4 text-slate-500">Még nincs lezárt tétel.</div>
                    ) : (
                      filteredClosedItems.map((item) => (
                        <div key={item.id} className={`rounded-2xl border p-4 ${selectedItemReport?.id === item.id ? "border-slate-900 bg-slate-50" : "border-slate-200 bg-white"}`}>
                          <button onClick={() => setSelectedItemReportId(item.id)} className="w-full text-left">
                            <div className="text-lg font-black text-slate-900">{item.product}</div>
                            <div className="text-sm text-slate-600">{item.machine}</div>
                            <div className="mt-2 text-sm text-slate-500">LOT: {item.lot}</div>
                            <div className="text-sm text-slate-500">PO: {item.po}</div>
                          </button>
                          <button
                            onClick={() => deleteItemReport(item.id)}
                            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700"
                          >
                            <Trash2 className="h-4 w-4" /> Törlés
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="rounded-3xl bg-slate-50 p-5">
                    {selectedItemReport ? (
                      <div className="space-y-3">
                        <div className="text-2xl font-black text-slate-900">Tétel riport részletek</div>
                        <div className="grid gap-3 md:grid-cols-2">
                          {[
                            ["Tétel", selectedItemReport.product],
                            ["Gép", selectedItemReport.machine],
                            ["LOT", selectedItemReport.lot],
                            ["PO", selectedItemReport.po],
                            ["Kész raklap", String(selectedItemReport.completedPallets)],
                            ["Lezárva", selectedItemReport.closedAt || "-"],
                          ].map(([label, value]) => (
                            <div key={label} className="rounded-2xl bg-white p-4">
                              <div className="text-xs text-slate-500">{label}</div>
                              <div className="text-lg font-black text-slate-900">{value}</div>
                            </div>
                          ))}
                        </div>

                        <div className="rounded-2xl bg-white p-4">
                          <div className="mb-3 text-lg font-black text-slate-900">Ehhez a tételhez tartozó műszakok</div>
                          <div className="space-y-2">
                            {reportsForSelectedItem.length === 0 ? (
                              <div className="text-slate-500">Ehhez a tételhez még nincs műszak riport.</div>
                            ) : (
                              reportsForSelectedItem.map((report) => (
                                <div key={report.id} className="rounded-2xl border border-slate-200 p-3">
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="font-black text-slate-900">{report.shift}</div>
                                    <div className="text-sm text-slate-500">{report.createdAt}</div>
                                  </div>
                                  <div className="mt-1 text-sm text-slate-600">Kész raklap: {report.completedPallets}</div>
                                  <div className="text-sm text-slate-600">Összes doboz: {report.totalBoxes}</div>
                                  <div className={`text-sm font-semibold ${report.partialBoxes > 0 ? "text-red-700" : "text-slate-600"}`}>Félkész doboz: {report.partialBoxes}</div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-slate-500">Nincs kiválasztott tétel riport.</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </Panel>
        )}

        {activeTab === "settings" && (
          <div className="grid gap-3 xl:grid-cols-[0.95fr_1.05fr]">
            <Panel className="p-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xl font-black text-slate-900">
                  <Factory className="h-5 w-5" /> Új tétel létrehozása
                </div>

                <div>
                  <FieldLabel>Mit gyártunk</FieldLabel>
                  <input value={newItem.product} onChange={(e) => setNewItem({ ...newItem, product: e.target.value })} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 px-4" />
                </div>
                <div>
                  <FieldLabel>LOT szám</FieldLabel>
                  <input value={newItem.lot} onChange={(e) => setNewItem({ ...newItem, lot: e.target.value })} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 px-4" />
                </div>
                <div>
                  <FieldLabel>PO szám</FieldLabel>
                  <input value={newItem.po} onChange={(e) => setNewItem({ ...newItem, po: e.target.value })} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 px-4" />
                </div>
                <div>
                  <FieldLabel>Melyik gépen</FieldLabel>
                  <select value={newItem.machine} onChange={(e) => setNewItem({ ...newItem, machine: e.target.value as Machine })} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 bg-white px-4">
                    {MACHINE_OPTIONS.map((machine) => (
                      <option key={machine} value={machine}>{machine}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <FieldLabel>Raklap / rendelés</FieldLabel>
                  <input type="number" value={newItem.palletsTarget} onChange={(e) => setNewItem({ ...newItem, palletsTarget: Number(e.target.value) || 0 })} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 px-4" />
                </div>
                <div>
                  <FieldLabel>Doboz / raklap</FieldLabel>
                  <input type="number" value={boxesPerPallet} onChange={(e) => setBoxesPerPallet(Math.max(Number(e.target.value) || 1, 1))} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 px-4" />
                </div>
                <button onClick={createItem} className="h-14 w-full rounded-2xl bg-slate-900 text-lg font-bold text-white">Tétel mentése</button>
              </div>
            </Panel>

            <Panel className="p-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xl font-black text-slate-900">
                  <Pencil className="h-5 w-5" /> Futó tétel módosítása
                </div>

                <div>
                  <FieldLabel>Aktív tétel kiválasztása</FieldLabel>
                  <select value={activeItemId} onChange={(e) => setActiveItemId(e.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 bg-white px-4">
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>{item.product} | {item.lot} | {item.machine}</option>
                    ))}
                  </select>
                </div>

                {activeItem && (
                  <div className="space-y-3 rounded-2xl bg-slate-50 p-4">
                    <div>
                      <FieldLabel>Mit gyártunk</FieldLabel>
                      <input value={activeItem.product} onChange={(e) => updateActiveItem("product", e.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 bg-white px-4" />
                    </div>
                    <div>
                      <FieldLabel>LOT szám</FieldLabel>
                      <input value={activeItem.lot} onChange={(e) => updateActiveItem("lot", e.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 bg-white px-4" />
                    </div>
                    <div>
                      <FieldLabel>PO szám</FieldLabel>
                      <input value={activeItem.po} onChange={(e) => updateActiveItem("po", e.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 bg-white px-4" />
                    </div>
                    <div>
                      <FieldLabel>Melyik gépen</FieldLabel>
                      <select value={activeItem.machine} onChange={(e) => updateActiveItem("machine", e.target.value as Machine)} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 bg-white px-4">
                        {MACHINE_OPTIONS.map((machine) => (
                          <option key={machine} value={machine}>{machine}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <FieldLabel>Raklap / rendelés</FieldLabel>
                      <input type="number" value={activeItem.palletsTarget} onChange={(e) => updateActiveItem("palletsTarget", Number(e.target.value) || 0)} className="mt-2 h-12 w-full rounded-2xl border border-slate-300 bg-white px-4" />
                    </div>
                  </div>
                )}
              </div>
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
}
