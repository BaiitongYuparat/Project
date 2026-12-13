import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { isAxiosError } from "axios";
import { IonIcon } from "@ionic/react";
import {
  addOutline,
  arrowBackOutline,
  checkmarkOutline,
  gridOutline,
  removeCircleOutline,
} from "ionicons/icons";

import Button from "../../components/Button";

import {
  CHART_CATEGORY_CHIPS,
  SET_PARTS,
  clearFreesizeNames,
  createBrandSizeChart,
  entryHasData,
  entryLabel,
  entryRowsToFormRows,
  freesizeWouldDropRows,
  isChipActive,
  resyncSetEntry,
  sortEntries,
  templateCategoryOf,
  toggleSetEntries,
  getBrandSizeChartById,
  updateBrandSizeChart,
} from "../../services/ShopAdmin/sizeChartService";
import {
  getSizeChartTemplates,
} from "../../services/ShopAdmin/productService";
import type {
  ProductGender,
  SizeChartEntryForm,
  SizeChartForm,
  SizeChartRowForm,
  SizeChartTemplate,
} from "../../types/product";

const GENDER_OPTIONS: { value: ProductGender; label: string }[] = [
  { value: "UNISEX", label: "ทุกเพศ (Unisex)" },
  { value: "MALE", label: "ชาย" },
  { value: "FEMALE", label: "หญิง" },
];

const MEASURE_COLUMNS: {
  field: keyof SizeChartRowForm;
  label: string;
}[] = [
  { field: "chest", label: "รอบอก" },
  { field: "waist", label: "รอบเอว" },
  { field: "hips", label: "รอบสะโพก" },
  { field: "length", label: "ความยาว" },
];

const EMPTY_ROW: SizeChartRowForm = {
  size: "",
  chest: "",
  waist: "",
  hips: "",
  length: "",
};

export default function SizeChartForm() {
  const { slug, id } = useParams<{ slug: string; id: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const isEdit = Boolean(id);

  // มาจากฟอร์มสินค้า (กด "เพิ่มตาราง" ใน modal สินค้า) — กลับเข้าหน้า Products ตรง ๆ
  const fromProducts =
    (location.state as { from?: string } | null)?.from === "products";

  const [form, setForm] = useState<SizeChartForm>({
    name: "",
    gender: "UNISEX",
    is_freesize: false,
    entries: [],
  });
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [templates, setTemplates] = useState<SizeChartTemplate[]>([]);

  // โหลดตาราง standard สำหรับปุ่ม preset
  useEffect(() => {
    let cancelled = false;

    getSizeChartTemplates()
      .then((items) => {
        if (!cancelled) setTemplates(items);
      })
      .catch((err) => console.error("Load templates error:", err));

    return () => {
      cancelled = true;
    };
  }, []);

  // โหลดตารางที่กำลังแก้ไข
  useEffect(() => {
    if (!isEdit || !slug || !id) return;

    let cancelled = false;

    (async () => {
      try {
        const chart = await getBrandSizeChartById(slug, id);

        if (cancelled) return;

        setForm({
          name: chart.name,
          gender: chart.gender ?? "UNISEX",
          is_freesize: chart.is_freesize ?? false,
          entries: sortEntries(chart.entries).map((entry) => ({
            category: entry.category,
            rows: entryRowsToFormRows(entry.rows),
          })),
        });
      } catch (err) {
        console.error("Load size chart error:", err);
        setError("ไม่สามารถโหลดตารางไซส์ได้");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isEdit, slug, id]);

  const updateEntry = (
    category: string,
    updater: (entry: SizeChartEntryForm) => SizeChartEntryForm,
  ) => {
    setForm((previous) => ({
      ...previous,
      entries: previous.entries.map((entry) =>
        entry.category === category ? updater(entry) : entry,
      ),
    }));
  };

  // ชิปหมวด: top / bottom / dress = 1 entry, set = 2 entry (ท่อนบน + ท่อนล่าง คัดลอกจาก top/bottom)
  const toggleCategory = (chip: string) => {
    const targets: readonly string[] = chip === "set" ? SET_PARTS : [chip];
    const active = isChipActive(form.entries, chip);

    if (
      active &&
      form.entries.some(
        (entry) => targets.includes(entry.category) && entryHasData(entry),
      ) &&
      !window.confirm(`เอาหมวด "${entryLabel(chip === "set" ? "set" : chip)}" ออก? ตารางที่กรอกไว้ของหมวดนี้จะหายไป`)
    ) {
      return;
    }

    setForm((previous) => {
      if (chip === "set") {
        return {
          ...previous,
          entries: toggleSetEntries(previous.entries, previous.is_freesize),
        };
      }

      const has = previous.entries.some((entry) => entry.category === chip);

      return {
        ...previous,
        entries: has
          ? previous.entries.filter((entry) => entry.category !== chip)
          : [
              ...previous.entries,
              {
                category: chip,
                rows: [
                  previous.is_freesize
                    ? { ...EMPTY_ROW, size: "FREESIZE" }
                    : { ...EMPTY_ROW },
                ],
              },
            ],
      };
    });
  };

  const handleUpdateRow = (
    category: string,
    rowIndex: number,
    field: keyof SizeChartRowForm,
    value: string,
  ) => {
    updateEntry(category, (entry) => ({
      ...entry,
      rows: entry.rows.map((row, index) =>
        index === rowIndex ? { ...row, [field]: value } : row,
      ),
    }));
  };

  // เปิด/ปิดโหมด Free Size (ไซส์เดียว) — เปิดแล้วแต่ละหมวดเหลือแถวเดียว size = FREESIZE
  // ตัววัด (รอบอก/เอว/สะโพก) ยังกรอกได้ตามปกติ เช่น ผ้ายืดยืดได้ถึง 34 นิ้ว
  const handleToggleFreesize = () => {
    if (
      !form.is_freesize &&
      freesizeWouldDropRows(form.entries) &&
      !window.confirm("เปิด Free Size จะเหลือแถวไซส์เดียวต่อหมวด แถวอื่นที่กรอกไว้จะหายไป ต้องการดำเนินการต่อ?")
    ) {
      return;
    }

    setForm((previous) => {
      const nextFreesize = !previous.is_freesize;

      return {
        ...previous,
        is_freesize: nextFreesize,
        // เปิดโหมด → ทุกหมวดเหลือแถวเดียว (เก็บตัววัดของแถวแรกไว้)
        entries: nextFreesize
          ? previous.entries.map((entry) => ({
              ...entry,
              rows: [
                {
                  ...(entry.rows[0] ?? { ...EMPTY_ROW }),
                  size: "FREESIZE",
                },
              ],
            }))
          : clearFreesizeNames(previous.entries),
      };
    });
  };

  const handleAddRow = (category: string) => {
    updateEntry(category, (entry) => ({
      ...entry,
      rows: [...entry.rows, { ...EMPTY_ROW }],
    }));
  };

  const handleRemoveRow = (category: string, rowIndex: number) => {
    updateEntry(category, (entry) => ({
      ...entry,
      rows: entry.rows.filter((_, index) => index !== rowIndex),
    }));
  };

  // เริ่มจากตาราง standard — โหลด rows ตาม category + เพศที่เลือก
  const applyStandardTemplate = (entryCategory: string) => {
    const category = templateCategoryOf(entryCategory);
    const candidates = templates.filter(
      (template) =>
        (template.gender === form.gender || template.gender === "UNISEX") &&
        (!template.category || template.category === category),
    );

    const exact = candidates.find(
      (template) =>
        template.gender === form.gender && template.category === category,
    );

    const template = exact ?? candidates[0];

    if (!template) {
      setError("ไม่พบตาราง standard สำหรับหมวดหมู่นี้");
      return;
    }

    setError("");
    updateEntry(entryCategory, (entry) => ({
      ...entry,
      rows: template.rows.map((row) => ({
        size: row.size,
        chest: row.chest === null ? "" : String(row.chest),
        waist: row.waist === null ? "" : String(row.waist),
        hips: row.hips === null ? "" : String(row.hips),
        length: row.length === null ? "" : String(row.length),
      })),
    }));
  };

  const validate = (): string | null => {
    if (!form.name.trim()) return "กรุณาตั้งชื่อตารางไซส์";
    if (form.entries.length === 0) return "เลือกอย่างน้อย 1 หมวดหมู่";

    for (const entry of form.entries) {
      const filledRows = entry.rows.filter((row) => row.size.trim());

      // Free Size = ไซส์เดียว → แถวเดียวเท่านั้น (ตัววัดว่างได้)
      if (form.is_freesize && filledRows.length > 1) {
        return `หมวด "${entryLabel(entry.category)}" แบบ Free Size ต้องมีไซส์เดียว`;
      }

      if (!form.is_freesize && filledRows.length === 0) {
        return `หมวด "${entryLabel(entry.category)}" ต้องมีไซส์อย่างน้อย 1 แถว`;
      }
    }

    return null;
  };

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();

      if (!slug) return;

      const validationError = validate();

      if (validationError) {
        setError(validationError);
        return;
      }

      try {
        setSaving(true);
        setError("");

        if (isEdit && id) {
          await updateBrandSizeChart(slug, id, form);
        } else {
          await createBrandSizeChart(slug, form);
        }

        // cache ของ charts ถูก invalidate ใน service แล้ว

        // มาจากฟอร์มสินค้า → กลับหน้า Products ตรง ๆ (draft ยังเก็บอยู่ ฟอร์มสินค้าจะถูกกู้)
        // ไม่งั้นกลับหน้าก่อนหน้า (หน้า list)
        if (fromProducts && slug) {
          navigate(`/shopadmin/${slug}/products`, { replace: true });
        } else {
          navigate(-1);
        }
      } catch (err) {
        console.error("Save size chart error:", err);

        setError(
          isAxiosError(err)
            ? err.response?.data?.message ?? "ไม่สามารถบันทึกตารางไซส์ได้"
            : "ไม่สามารถบันทึกตารางไซส์ได้",
        );
      } finally {
        setSaving(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slug, id, isEdit, form, navigate, fromProducts],
  );

  // ย้อนกลับ: มาจากฟอร์มสินค้า → กลับหน้า Products ตรง ๆ (draft ยังเก็บอยู่ ฟอร์มสินค้าจะถูกกู้)
  const handleBack = () => {
    if (fromProducts && slug) {
      navigate(`/shopadmin/${slug}/products`, { replace: true });
    } else {
      navigate(-1);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-10">
      <div className="mx-auto max-w-3xl">
        {/* Header */}
        <div className="mb-6">
          <button
            type="button"
            onClick={handleBack}
            className="mb-3 flex items-center gap-2 text-sm text-[#8B806E] transition-colors hover:text-[#332F29]"
          >
            <IonIcon icon={arrowBackOutline} />
            {fromProducts ? "ย้อนกลับไปกรอกฟอร์มสินค้า" : "ย้อนกลับ"}
          </button>

          {fromProducts && (
            <p className="mb-1 text-xs text-[#AB7D33]">
              ข้อมูลฟอร์มสินค้าที่กรอกไว้ถูกเก็บไว้แล้ว — กลับไปแล้วจะได้ฟอร์มเดิมพร้อมเลือกตารางนี้
            </p>
          )}

          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#AB7D33]">

            Size Chart

          </p>

          <h1 className="mt-1 text-left text-[28px] font-bold leading-tight tracking-tight text-[#332F29]">
            {isEdit ? "แก้ไขตารางไซส์" : "เพิ่มตารางไซส์"}
          </h1>

          <p className="mt-2 text-base text-[#8B806E]">
            ตั้งชื่อ collection เลือกเพศ แล้วเพิ่มตารางไซส์ในแต่ละหมวดหมู่
          </p>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-5 rounded-xl border border-[#F3D5CB] bg-[#FDF3EF] px-4 py-3 text-sm text-[#B4452F] shadow-card">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex min-h-[300px] items-center justify-center rounded-2xl border border-line bg-white shadow-card text-sm text-[#8B806E]">
            กำลังโหลด...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Name */}
            <label className="block rounded-2xl border border-line bg-white shadow-card p-5 transition-colors focus-within:border-[#CFAE6E] focus-within:ring-4 focus-within:ring-[#C2974A]/10">
              <span className="mb-1 block text-sm font-medium text-[#332F29]">
                ชื่อตาราง <span className="text-red-500">*</span>
              </span>

              <input
                type="text"
                value={form.name}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    name: event.target.value,
                  }))
                }
                placeholder="เช่น collection 1, Summer 2026"
                className="w-full rounded-lg border border-[#E9DFC9] px-3 py-2.5 text-sm outline-none transition-colors placeholder:text-[#C4BBA9] focus:border-[#C2974A] focus:ring-2 focus:ring-[#C2974A]/15"
              />
            </label>

            {/* Gender */}
            <div className="rounded-2xl border border-line bg-white shadow-card p-5">
              <p className="text-sm font-medium text-[#332F29]">เพศ</p>

              <div className="mt-3 flex flex-wrap gap-2">
                {GENDER_OPTIONS.map((option) => {
                  const active = form.gender === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setForm((previous) => ({
                          ...previous,
                          gender: option.value,
                        }))
                      }
                      className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm transition-all ${
                        active
                          ? "bg-[#C2974A] font-medium text-white shadow-sm"
                          : "bg-[#FCFAF6] text-[#786E5D] hover:bg-[#F8F4EA]"
                      }`}
                    >
                      <IonIcon
                        icon={checkmarkOutline}
                        className={`text-xs transition-opacity ${
                          active ? "opacity-100" : "hidden"
                        }`}
                        aria-hidden
                      />
                      {option.label}
                    </button>
                  );
                })}
              </div>

              {/* Free Size — ไซส์เดียว (ใช้ได้กับทุกหมวด) */}
              <label className="mt-4 flex w-fit cursor-pointer items-center gap-2.5 rounded-xl bg-[#FCFAF6] px-3.5 py-2.5 text-sm text-[#332F29]">
                <input
                  type="checkbox"
                  checked={form.is_freesize}
                  onChange={handleToggleFreesize}
                  className="h-4 w-4 accent-[#C2974A]"
                />
                <span className="font-medium">Free Size (ไซส์เดียว)</span>
                <span className="text-xs text-[#8B806E]">
                  แต่ละหมวดเหลือแถวเดียว ชื่อ "FREESIZE" — ตัววัดยังกรอกได้
                </span>
              </label>
            </div>

            {/* Categories */}
            <div className="rounded-2xl border border-line bg-white shadow-card p-5">
              <p className="text-sm font-medium text-[#332F29]">
                หมวดหมู่ที่ตารางนี้ครอบคลุม
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {CHART_CATEGORY_CHIPS.map((category) => {
                  const active = isChipActive(form.entries, category);

                  return (
                    <button
                      key={category}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleCategory(category)}
                      className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm capitalize transition-all ${
                        active
                          ? "bg-[#C2974A] font-medium text-white shadow-sm"
                          : "bg-[#FCFAF6] text-[#786E5D] hover:bg-[#F8F4EA]"
                      }`}
                    >
                      <IonIcon
                        icon={checkmarkOutline}
                        className={`text-xs transition-opacity ${
                          active ? "opacity-100" : "hidden"
                        }`}
                        aria-hidden
                      />
                      {category}
                    </button>
                  );
                })}
              </div>

              <p className="mt-3 text-xs text-[#A39988]">
                Set (ชุด) จะมีตารางท่อนบนและท่อนล่างแยกกัน ค่าเริ่มต้นคัดลอกจาก top / bottom
                ที่กรอกไว้ แล้วแก้แยกได้
              </p>
            </div>

            {/* Per-category editors */}
            {form.entries.map((entry) => (
              <div
                key={entry.category}
                className="rounded-2xl border border-line bg-white shadow-card p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex items-center gap-2.5 text-sm font-medium capitalize text-[#332F29]">
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FCFAF6] text-[#C2974A]"
                      aria-hidden
                    >
                      <IonIcon icon={gridOutline} className="text-base" />
                    </span>
                    ตารางไซส์ — {entryLabel(entry.category)}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {(SET_PARTS as readonly string[]).includes(entry.category) && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setForm((previous) => ({
                            ...previous,
                            entries: resyncSetEntry(
                              previous.entries,
                              entry.category,
                              previous.is_freesize,
                            ),
                          }))
                        }
                      >
                        ดึงจาก {entry.category === "set_top" ? "top" : "bottom"} ใหม่
                      </Button>
                    )}

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => applyStandardTemplate(entry.category)}
                    >
                      เริ่มจากตาราง standard
                    </Button>
                  </div>
                </div>

                {/* Rows */}
                {entry.rows.length > 0 && (
                  <div className="mt-4 overflow-x-auto rounded-xl border border-[#F0E8DA]">
                    <table className="w-full min-w-[480px] text-left text-sm">
                      <thead className="bg-[#FCFAF6] text-[11px] uppercase tracking-wide text-[#786E5D]">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">ไซส์</th>

                          {MEASURE_COLUMNS.map((column) => (
                            <th
                              key={column.field}
                              className="px-3 py-2.5 font-semibold"
                            >
                              {column.label} (ซม.)
                            </th>
                          ))}

                          <th className="px-3 py-2.5" />
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-[#F0E8DA]">
                        {entry.rows.map((row, rowIndex) => (
                          <tr
                            key={rowIndex}
                            className="group/row transition-colors hover:bg-[#FCFAF6]"
                          >
                            <td className="px-3 py-2">
                              <input
                                type="text"
                                value={form.is_freesize ? "FREESIZE" : row.size}
                                onChange={(event) =>
                                  handleUpdateRow(
                                    entry.category,
                                    rowIndex,
                                    "size",
                                    event.target.value,
                                  )
                                }
                                disabled={form.is_freesize}
                                placeholder="S, M, L..."
                                className="w-20 rounded-lg border border-[#E9DFC9] bg-white px-2 py-1.5 text-sm outline-none transition-colors placeholder:text-[#C4BBA9] focus:border-[#C2974A] focus:ring-2 focus:ring-[#C2974A]/15 disabled:bg-[#FCFAF6] disabled:text-[#786E5D]"
                              />
                            </td>

                            {MEASURE_COLUMNS.map((column) => (
                              <td key={column.field} className="px-3 py-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.1"
                                  value={row[column.field]}
                                  onChange={(event) =>
                                    handleUpdateRow(
                                      entry.category,
                                      rowIndex,
                                      column.field,
                                      event.target.value,
                                    )
                                  }
                                  placeholder="—"
                                  className="w-20 rounded-lg border border-[#E9DFC9] bg-white px-2 py-1.5 text-sm outline-none transition-colors placeholder:text-[#C4BBA9] focus:border-[#C2974A] focus:ring-2 focus:ring-[#C2974A]/15"
                                />
                              </td>
                            ))}

                            <td className="px-3 py-2 text-right">
                              {!form.is_freesize && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveRow(entry.category, rowIndex)
                                  }
                                  className="rounded-lg p-2 text-red-400 transition-colors hover:bg-red-50 hover:text-red-500 focus-visible:text-red-500 md:opacity-0 md:group-hover/row:opacity-100 md:focus-visible:opacity-100"
                                  aria-label="ลบแถวไซส์"
                                >
                                  <IonIcon icon={removeCircleOutline} />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {!form.is_freesize && (
                  <button
                    type="button"
                    onClick={() => handleAddRow(entry.category)}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#DCCFB8] py-2.5 text-sm font-medium text-[#AB7D33] transition-colors hover:bg-[#F8F4EA]"
                  >
                    <IonIcon icon={addOutline} className="text-base" />
                    เพิ่มแถวไซส์
                  </button>
                )}
              </div>
            ))}

            {/* Footer */}
            <div className="flex justify-end gap-3 pb-4">
              <Button type="button" onClick={handleBack} variant="outline">
                ยกเลิก
              </Button>

              <Button type="submit" disabled={saving} variant="secondary">
                {saving
                  ? "กำลังบันทึก..."
                  : isEdit
                    ? "บันทึกการแก้ไข"
                    : "สร้างตาราง"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
