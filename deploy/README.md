# เอาเว็บขึ้น AWS EC2

backend, เว็บลูกค้า และเว็บแอดมินอยู่บน EC2 เครื่องเดียว มี Caddy รับ https ส่วนฐานข้อมูล (RDS) และรูป (S3) ใช้ของเดิม

```
https://shop.<โดเมน>/     → frontend
https://admin.<โดเมน>/    → admin-frontend
ทั้งสองโดเมน /api/*        → backend (127.0.0.1:3000)
```

เว็บกับ API ต้องอยู่โดเมนเดียวกัน เพราะ cookie login เป็น `sameSite: lax` และ backend ต้องรันตัวเดียว เพราะงานลองชุดและตัวจำกัดความถี่อยู่ในหน่วยความจำของโปรเซส

## สำหรับคนรัน deploy

merge อย่างเดียวเว็บยังไม่ขึ้น ต้องรันสคริปต์จากเครื่องที่มีกุญแจของ EC2

สิ่งที่ต้องมี:
- Mac, Linux หรือ Windows ผ่าน WSL พร้อม Node 22, `ssh` และ `rsync`
- ไฟล์กุญแจ `.pem` ที่ตั้ง `chmod 400` แล้ว (ห้ามใส่ใน repo)
- `frontend/.env` และ `admin-frontend/.env` ที่มี `VITE_GOOGLE_CLIENT_ID`
- `deploy/config.env` ที่ `SERVER` เป็น IP ของเครื่อง และ `SSH_KEY` ชี้ไปที่ไฟล์กุญแจ เช่น `SSH_KEY=~/.ssh/longdress.pem`
- กฎ SSH (22) ใน security group ของ EC2 อนุญาต IP ของคนรัน

ก่อนรัน `setup` เช็กว่าเครื่องไม่มีโปรแกรมอื่นใช้พอร์ต 80, 443 หรือ 3000 อยู่ (`sudo ss -ltnp`)

ถ้าเครื่องและ RDS พร้อมแล้ว เริ่มที่ข้อ 5 ด้านล่าง

## ครั้งแรก

1. **EC2** (region Sydney, VPC เดียวกับ RDS): Ubuntu 24.04, t3.small, 20 GB พร้อม Elastic IP
   Security group: 22 = My IP, 80 และ 443 = Anywhere ห้ามเปิด 3000
2. **RDS**: ใน security group ของ RDS เพิ่ม PostgreSQL 5432 จาก security group ของ EC2
3. **โดเมน**: A record `shop` และ `admin` ชี้มาที่ Elastic IP หรือใช้ `shop.<IP>.sslip.io` ชั่วคราว
4. **Google Cloud Console → Credentials**: เพิ่ม `https://shop.<โดเมน>` และ `https://admin.<โดเมน>` ใน Authorized JavaScript origins ของ client ID แต่ละเว็บ
5. คัดลอก `config.env.example` เป็น `config.env` แล้วแก้ค่า
6. เตรียมเครื่อง: `bash deploy/deploy.sh setup`
7. กรอกค่าจริงบนเซิร์ฟเวอร์ (ดูชื่อตัวแปรใน `backend.env.example`)
   ```bash
   ssh -i ~/.ssh/vto.pem ubuntu@<IP>
   nano /opt/vto/backend/.env
   ```
   `JWT_SECRET` ต้องสร้างใหม่ด้วย `openssl rand -hex 32` ห้ามใช้ค่าเดียวกับเครื่อง dev เพราะใช้ฐานข้อมูลร่วมกัน
8. เอาเว็บขึ้น: `bash deploy/deploy.sh`

## อัปเดตครั้งต่อไป

```bash
bash deploy/deploy.sh
```

สคริปต์ส่งโค้ดที่อยู่ในเครื่องตอนนั้น รวมไฟล์ที่ยังไม่ commit และ**ไม่รัน migration ให้** เพราะเป็นฐานข้อมูลที่ทีมใช้ร่วมกัน ดูว่ามีค้างไหมด้วย `bash deploy/deploy.sh migrate-status` (รันหลัง deploy ครั้งแรก)

## ดูปัญหา (บนเซิร์ฟเวอร์)

```bash
sudo journalctl -u vto-backend -n 100     # log ของ backend
sudo journalctl -u caddy -n 100           # log ของ https / โดเมน
sudo systemctl restart vto-backend        # หลังแก้ .env
```
