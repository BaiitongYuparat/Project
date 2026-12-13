import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";

import {
  getBrandMembers,
  addBrandMember,
  removeBrandMember,
  getOwnerTransferStatus,
  requestOwnerTransfer,
  cancelOwnerTransfer,
} from "../../services/ShopAdmin/brandService";
import type {
  BrandMember,
  BrandMemberRole,
  OwnerTransferRequest,
} from "../../types/brand";

import Button from "../../components/Button";

import AddMemberForm from "../../components/shopadmin/admin/AddMemberForm";
import MemberTable from "../../components/shopadmin/admin/MemberTable";
import ConfirmRemoveModal from "../../components/shopadmin/admin/ConfirmRemoveModal";
import OwnerTransferModal from "../../components/shopadmin/admin/OwnerTransferModal";

type Toast = {
  type: "success" | "error";
  message: string;
};

// axios error ที่มี shape จาก response
type ApiError = {
  response?: {
    data?: {
      message?: string;
    };
  };
};

const getApiErrorMessage = (err: unknown, fallback: string) => {
  const apiError = err as ApiError;
  return apiError?.response?.data?.message || fallback;
};

const CURRENT_ROLE_META: Record<BrandMemberRole, { label: string; className: string }> = {
  OWNER: { label: "คุณ: เจ้าของร้าน", className: "bg-[#FBF5E8] text-[#8D6428] ring-[#EADFBF]" },
  ADMIN: { label: "คุณ: แอดมิน", className: "bg-[#FBF9F2] text-[#8D6428] ring-[#EADFBF]" },
};

function CurrentRoleBadge({ role }: { role: BrandMemberRole }) {
  const meta = CURRENT_ROLE_META[role] ?? CURRENT_ROLE_META.ADMIN;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

export default function ShopAdminManagement() {
  const { slug } = useParams<{ slug: string }>();

  const [members, setMembers] = useState<BrandMember[]>([]);
  const [currentRole, setCurrentRole] = useState<BrandMemberRole>("ADMIN");
  const [loading, setLoading] = useState(true);
  // refetch เบื้องหลัง (เช่น หลัง mutation) — ไม่ซ่อนตารางด้วย skeleton
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // toggle แสดงฟอร์มเพิ่มสมาชิก
  const [showAddForm, setShowAddForm] = useState(false);

  const [confirmMember, setConfirmMember] = useState<BrandMember | null>(null);
  const [removing, setRemoving] = useState(false);

  // คำขอเปลี่ยน OWNER (ยื่นได้เฉพาะ OWNER ปัจจุบัน — รอ Super Admin อนุมัติ)
  const [ownerTransferRequest, setOwnerTransferRequest] =
    useState<OwnerTransferRequest | null>(null);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [confirmCancelTransfer, setConfirmCancelTransfer] = useState(false);
  const [cancellingTransfer, setCancellingTransfer] = useState(false);

  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);

  const showToast = useCallback((next: Toast) => {
    setToast(next);

    // auto-dismiss ใน 4 วินาที
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    return () => window.clearTimeout(toastTimerRef.current);
  }, []);

  const fetchMembers = useCallback(
    async (opts: { force?: boolean; showSkeleton?: boolean } = {}) => {
      if (!slug) return;

      try {
        // skeleton เฉพาะตอนยังไม่มีข้อมูลให้แสดง — refetch หลัง mutation ให้ตารางเดิมค้างไว้แล้วอัปเดตแทน
        if (opts.showSkeleton) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }
        setError("");

        const [membersResult, transferResult] = await Promise.allSettled([
          getBrandMembers(slug, { force: opts.force }),
          getOwnerTransferStatus(slug, { force: opts.force }),
        ]);

        if (membersResult.status === "fulfilled") {
          setMembers(membersResult.value.members);
          setCurrentRole(membersResult.value.currentRole);
        } else {
          setMembers([]);
          setError(getApiErrorMessage(membersResult.reason, "ไม่สามารถโหลดรายชื่อสมาชิกได้"));
          console.error("Failed to load members:", membersResult.reason);
          return;
        }

        if (transferResult.status === "fulfilled") {
          setOwnerTransferRequest(transferResult.value.request);
        } else {
          setOwnerTransferRequest(null);
          console.error("Failed to load owner transfer status:", transferResult.reason);
        }
      } catch (err) {
        setMembers([]);
        setError(getApiErrorMessage(err, "ไม่สามารถโหลดรายชื่อสมาชิกได้"));
        console.error("Failed to load members:", err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [slug],
  );

  // เริ่มโหลดรายการสมาชิกเมื่อเข้าหน้า / เปลี่ยน slug
  useEffect(() => {
    fetchMembers({ showSkeleton: true });
  }, [fetchMembers]);

  const handleAddMember = async (email: string) => {
    if (!slug) return;

    try {
      const result = await addBrandMember(slug, email);

      // ใส่สมาชิกใหม่ลงตารางทันที ไม่ต้องรอ refetch
      setMembers((prev) =>
        prev.some((m) => m.id === result.member.id) ? prev : [...prev, result.member],
      );

      showToast({ type: "success", message: `${email} ถูกเพิ่มเป็น ADMIN แล้ว` });
      setShowAddForm(false);
    } finally {
      // ถ้าเพิ่มไม่สำเร็จ error จะไปโชว์ใน AddMemberForm แต่ยัง refetch รายการให้ใหม่ (force เพื่อข้าม cache)
      await fetchMembers({ force: true });
    }
  };

  const handleRemoveClick = (member: BrandMember) => {
    setConfirmMember(member);
  };

  const handleConfirmRemove = async () => {
    if (!slug || !confirmMember) return;

    try {
      setRemoving(true);
      await removeBrandMember(slug, confirmMember.id);

      // เอาออกจากตารางทันที (optimistic) ไม่ต้องรอ refetch
      setMembers((prev) => prev.filter((m) => m.id !== confirmMember.id));

      showToast({
        type: "success",
        message: `${
          confirmMember.name || confirmMember.email
        } ถูกลบออกจากร้านแล้ว`,
      });
      setConfirmMember(null);

      // reconcile กับข้อมูลจริงจาก server (force เพื่อข้าม cache ที่ยัง stale)
      await fetchMembers({ force: true });
    } catch (err) {
      showToast({
        type: "error",
        message: getApiErrorMessage(err, "ลบสมาชิกไม่สำเร็จ"),
      });
      setConfirmMember(null);
    } finally {
      setRemoving(false);
    }
  };

  const handleCancelOwnerTransfer = async () => {
    if (!slug) return;

    try {
      setCancellingTransfer(true);
      const res = await cancelOwnerTransfer(slug);
      showToast({
        type: "success",
        message: res.message || "ยกเลิกคำขอเปลี่ยน OWNER แล้ว",
      });
      setOwnerTransferRequest(res.request);
      setConfirmCancelTransfer(false);
    } catch (err: unknown) {
      showToast({
        type: "error",
        message:
          (err as { response?: { data?: { message?: string } } })?.response
            ?.data?.message || "ยกเลิกคำขอเปลี่ยน OWNER ไม่สำเร็จ",
      });
    } finally {
      setCancellingTransfer(false);
    }
  };

  const handleSubmitOwnerTransfer = async (email: string) => {
    if (!slug) return;

    const res = await requestOwnerTransfer(slug, email);
    showToast({
      type: "success",
      message: res.message || "ส่งคำขอเปลี่ยน OWNER แล้ว รอ Super Admin อนุมัติ",
    });
    setOwnerTransferRequest(res.request);
    setShowTransferModal(false);
    await fetchMembers({ force: true });
  };

  return (
    <div className="p-4 sm:p-6 lg:p-10">
      <div className="mx-auto max-w-6xl space-y-6">

        {/* Header */}
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#AB7D33]">
            Team
          </p>
          <h1 className="mt-1 text-left text-[28px] font-bold leading-tight tracking-tight text-[#332F29]">
            จัดการผู้ดูแลร้าน
          </h1>

          <p className="text-sm text-[#8B806E] mt-1">
            จัดการผู้ใช้ที่สามารถเข้าถึงร้านของคุณได้
          </p>

          {/* บทบาทของผู้ใช้ปัจจุบัน + ปุ่มจัดการ (เพิ่มสมาชิก / ขอเปลี่ยน OWNER) */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <CurrentRoleBadge role={currentRole} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentRole === "OWNER" &&
                (!ownerTransferRequest ||
                  ownerTransferRequest.status !== "PENDING") && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowTransferModal(true)}
                  >
                    ขอเปลี่ยน OWNER
                  </Button>
                )}

              {currentRole === "OWNER" && (
                <Button
                  type="button"
                  variant={showAddForm ? "outline" : "primary"}
                  size="sm"
                  onClick={() => setShowAddForm((prev) => !prev)}
                >
                  {showAddForm ? "ยกเลิก" : "+ เพิ่มสมาชิก"}
                </Button>
              )}
            </div>
          </div>

          {/* แถบสถานะคำขอเปลี่ยน OWNER ที่กำลังรอ Super Admin อนุมัติ */}
          {currentRole === "OWNER" &&
            ownerTransferRequest?.status === "PENDING" && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#EADFBF] bg-gradient-to-r from-[#FBF5E8] to-[#FBF9F2] px-4 py-3 text-sm text-[#72521F] shadow-card">
                <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#C2974A]" />
                <span>
                มีคำขอเปลี่ยน OWNER ไปยัง{" "}
                <span className="font-medium">
                  {ownerTransferRequest.new_owner_email}
                </span>{" "}
                ที่กำลังรอ Super Admin อนุมัติ
                </span>
                <div className="ml-auto flex shrink-0 items-center gap-2">
                  {confirmCancelTransfer ? (
                    <>
                      <span className="text-xs">ยืนยันยกเลิกคำขอ?</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={cancellingTransfer}
                        onClick={() => setConfirmCancelTransfer(false)}
                      >
                        ไม่ยกเลิก
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={cancellingTransfer}
                        onClick={handleCancelOwnerTransfer}
                      >
                        {cancellingTransfer ? "กำลังยกเลิก..." : "ยืนยัน"}
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmCancelTransfer(true)}
                    >
                      ยกเลิกคำขอ
                    </Button>
                  )}
                </div>
              </div>
            )}
        </div>

        {/* Add Member: กดปุ่มเพื่อเปิดฟอร์มเพิ่มสมาชิก (เฉพาะ OWNER) */}
        {currentRole === "OWNER" && showAddForm && (
          <AddMemberForm onAdd={handleAddMember} />
        )}

        {/* Member Table */}
        {refreshing && !loading && (
          <p className="text-right text-xs text-[#8B806E]">กำลังอัปเดตรายชื่อ...</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-white p-10 text-center text-[#8B806E] shadow-card">
            <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-[#EADFBF] border-t-[#AB7D33]" />
            กำลังโหลดรายชื่อสมาชิก...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-line bg-white p-8 text-center shadow-card">
            <p className="mb-4 text-[#B4452F]">{error}</p>

            <Button variant="outline" size="sm"
              onClick={() => fetchMembers({ force: true, showSkeleton: true })}
            >
              ลองอีกครั้ง
            </Button>
          </div>
        ) : (
          <MemberTable
            members={members}
            canManage={currentRole === "OWNER"}
            onRemove={handleRemoveClick}
          />
        )}

      </div>

      {/* Owner transfer modal — ยื่นคำขอเปลี่ยน OWNER (เฉพาะ OWNER ปัจจุบัน) */}
      {showTransferModal && (
        <OwnerTransferModal
          currentOwnerEmail={
            members.find(
              (m) => m.role === "OWNER" && m.email
            )?.email ?? ""
          }
          onSubmit={handleSubmitOwnerTransfer}
          onCancel={() => setShowTransferModal(false)}
        />
      )}

      {/* Confirm remove modal */}
      <ConfirmRemoveModal
        member={confirmMember}
        loading={removing}
        onCancel={() => setConfirmMember(null)}
        onConfirm={handleConfirmRemove}
      />

      {/* Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-6 right-6 z-50 max-w-sm rounded-xl px-4 py-3 shadow-lg text-sm ${
            toast.type === "success"
              ? "bg-gradient-to-r from-[#AB7D33] to-[#8D6428] text-white"
              : "bg-gradient-to-r from-[#B4452F] to-[#9A3A27] text-white"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}