import type { BrandMember } from "../../../types/brand";
import Button from "../../Button";

interface MemberTableProps {
  members: BrandMember[];
  canManage: boolean;
  onRemove: (member: BrandMember) => void;
}

export default function MemberTable({
  members,
  canManage,
  onRemove,
}: MemberTableProps) {
  // สิทธิ์ลบ: ลบได้เฉพาะแถว ADMIN (ทุกคนห้ามลบ OWNER — การเปลี่ยน OWNER ต้องยื่นคำขอไปยัง Super Admin)
  const canRemoveMember = (member: BrandMember) => {
    return canManage && member.role !== "OWNER";
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
      <div className="border-b border-[#EFE7D8] bg-gradient-to-r from-white to-[#FBF8F2] p-5">
        <h3 className="text-lg font-semibold text-[#332F29]">
          สมาชิกของร้าน
        </h3>
        <p className="text-sm text-[#8B806E] mt-1">
          มีสมาชิก {members.length} คนที่เข้าถึงร้านนี้ได้
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-[#EFE7D8] bg-[#FBF8F2] text-[12px] font-semibold tracking-wide text-[#8B7B6A]">
            <tr>
              <th className="px-5 py-3 font-medium">สมาชิก</th>
              <th className="px-5 py-3 font-medium">บทบาท</th>
              <th className="px-5 py-3 font-medium">วันที่เข้าร่วม</th>
              {canManage && (
                <th className="px-5 py-3 font-medium text-right">
                  จัดการ
                </th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#F0E8DA]">
            {members.map((member) => {
              const manageable = canRemoveMember(member);

              return (
                <tr key={member.id} className="transition-colors hover:bg-[#FCFAF6]">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ring-2 ring-white ${
                          member.role === "OWNER"
                            ? "bg-gradient-to-br from-[#E6D2A8] to-[#C2974A] text-white"
                            : "bg-gradient-to-br from-[#DCC79A] to-[#AB7D33] text-white"
                        }`}
                      >
                        {(member.name || member.email || "?").trim().charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#332F29]">
                          {member.name || "ผู้ใช้ที่ไม่ระบุชื่อ"}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#8B806E]">
                          {member.email}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-5 py-4">
                    {/* [REQ] ไม่มีการเปลี่ยน role ในหน้านี้แล้ว — ห้าม promote เป็น OWNER ทุกกรณี
                        การเปลี่ยน OWNER ต้องยื่นคำขอไปยัง Super Admin เท่านั้น */}
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                        member.role === "OWNER"
                          ? "bg-[#FBF5E8] text-[#8D6428] ring-[#EADFBF]"
                          : "bg-[#FBF9F2] text-[#8D6428] ring-[#EADFBF]"
                      }`}
                    >
                      {member.role}
                    </span>
                  </td>

                  <td className="px-5 py-4 tabular-nums text-[#8B806E]">
                    {new Date(member.created_at).toLocaleDateString()}
                  </td>

                  {canManage && (
                    <td className="px-5 py-4 text-right">
                      {manageable && (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => onRemove(member)}
                        >
                          ลบ
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}

            {members.length === 0 && (
              <tr>
                <td
                  colSpan={canManage ? 4 : 3}
                  className="px-5 py-10 text-center text-[#8B806E]"
                >
                  ไม่พบสมาชิก
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
