-- OWNER ยกเลิกคำขอเปลี่ยน OWNER ที่ยัง PENDING ได้เอง
ALTER TYPE "OwnerTransferRequestStatus" ADD VALUE 'CANCELLED';
