# MyAPART (AptCloud) — Cloud Apartment Management System

Aplikasi web manajemen apartemen berbasis cloud (**Frontend + Backend REST API**) yang dirancang untuk Tugas 9 mata kuliah **Komputasi Awan dan Terdistribusi (CAK3EAB3)** dan siap di-deploy ke **Amazon Web Services (AWS)**.

> **Kepatuhan Syarat Tugas:**
> - **Tanpa Database (No Database):** Seluruh data persisten disimpan di memori menggunakan struktur Python `dict` (`units_db`, `residents_db`, `billings_db`) dan di-seed awal sesuai data mockup.
> - **Minimal 3 Entitas + CRUD Penuh:** `Units`, `Residents`, dan `Billings`.
> - **Fitur Lintas Entitas (Cross-Entity):**
>   - **Check-In Penghuni (`POST /api/residents`)** & **Check-Out (`DELETE /api/residents/{id}`)** otomatis menyinkronkan status `Available` / `Occupied` pada entitas `Units`.
>   - **Auto-Calculate Invoice (`POST /api/billings` & `POST /api/billings/generate`)** mengambil tarif `monthly_rent + ipl_fee` dari `Units` dan penghuni aktif dari `Residents`.
>   - **In-Memory Join (`GET /api/billings`)** dan **Dashboard Summary (`GET /api/summary`)** menggabungkan `Units`, `Residents`, dan `Billings`.
> - **Dua Aktor Use Case:** Mode **Pengelola Gedung** (`Building Admin`) dan **Portal Penghuni** (`Resident` — UC1 & UC2).

---

## Arsitektur Sistem

```text
[ Browser User ]
       |
       | HTTP (Port 80 / ALB Port 80/443)
       v
[ Nginx Reverse Proxy / Static Frontend ]
  |-- Static HTML/CSS/JS (frontend/)
  |-- Proxy /api/*, /docs, /health --> [ FastAPI + Uvicorn (Port 8000) ]
                                              |
                                              v
                                 [ In-Memory Python Dict Store ]
                                   - units_db      (10 unit awal)
                                   - residents_db  (8 penghuni awal)
                                   - billings_db   (21 tagihan awal)
```

---

## Teknologi yang Dipakai

1. **Backend — Python 3.12 + FastAPI + Uvicorn + Pydantic v2**
   - **FastAPI:** Framework web API modern Python dengan validasi otomatis, performa tinggi (ASGI), dan dokumentasi interaktif Swagger UI (`/docs`).
   - **Pydantic v2:** Validasi tipe data request/response (`UnitCreate`, `ResidentCreate`, `BillingPayRequest`, dll).
   - **Uvicorn:** ASGI server ringan untuk menjalankan FastAPI di AWS EC2 / Docker.
   - **In-Memory Python `dict` + `threading.Lock`:** Menyimpan 3 entitas (`units_db`, `residents_db`, `billings_db`) tanpa database sesuai ketentuan mata kuliah, aman terhadap race condition.
2. **Frontend — HTML5 + CSS3 + Modular Vanilla JavaScript (Zero-Build)**
   - Tidak memerlukan `node_modules` atau proses bundling sehingga sangat ringan di-host langsung di **AWS S3**, **Nginx**, maupun disajikan oleh FastAPI.
   - Menggunakan namespace `window.MyApart` dengan 6 tampilan (`dashboard`, `units`, `residents`, `billings`, `arrears`, dan `resident_portal`).
3. **Deployment & Cloud — Docker, Docker Compose, Nginx, Systemd, dan AWS**
   - **Docker & Docker Compose:** Mempaketkan aplikasi agar portabel di **EC2**, **Amazon ECS**, atau **AWS App Runner**.
   - **Nginx:** Melayani file statis frontend dan menjadi reverse proxy ke FastAPI pada port `80`.
   - **Health Check (`GET /api/health`):** Mengembalikan status sehat beserta `instance_hostname` agar kompatibel dengan **AWS Application Load Balancer (ALB)** dan **Auto Scaling Group** (skalabilitas horizontal).

---

## Daftar Endpoint REST API

Seluruh endpoint tersedia di bawah prefix `/api` (serta alias langsung di root seperti `/units`, `/residents`, `/billings`, `/summary`, `/health`).

| Method | Endpoint | Deskripsi | Entitas |
|---|---|---|---|
| `GET` | `/api/units` | Daftar unit + filter (`tower`, `status`, `search`) | `Units`, `Residents` |
| `POST` | `/api/units` | Tambah unit apartemen baru | `Units` |
| `PUT` | `/api/units/{unit_id}` | Update tarif sewa, IPL, atau status unit | `Units` |
| `DELETE` | `/api/units/{unit_id}` | Hapus unit (ditolak jika masih terisi) | `Units` |
| `GET` | `/api/residents` | Daftar penghuni + info unit | `Residents`, `Units` |
| `POST` | `/api/residents` | Check-In penghuni baru (unit otomatis `Occupied`) | `Residents`, `Units` |
| `PUT` | `/api/residents/{resident_id}` | Update / pindah unit / nonaktifkan penghuni | `Residents`, `Units` |
| `DELETE` | `/api/residents/{resident_id}` | Check-Out penghuni (unit otomatis `Available`) | `Residents`, `Units` |
| `GET` | `/api/billings` | Daftar tagihan dengan in-memory join | `Billings`, `Units`, `Residents` |
| `POST` | `/api/billings` | Terbitkan tagihan (auto-kalkulasi Sewa + IPL) | `Billings`, `Units`, `Residents` |
| `POST` | `/api/billings/generate` | Generate tagihan bulanan untuk semua unit aktif | `Billings`, `Units`, `Residents` |
| `PUT` | `/api/billings/{billing_id}/pay` | Konfirmasi pembayaran tagihan (`Paid`) | `Billings` |
| `PUT` | `/api/billings/{billing_id}` | Edit rincian atau status tagihan | `Billings` |
| `DELETE` | `/api/billings/{billing_id}` | Hapus tagihan | `Billings` |
| `GET` | `/api/summary?period=2026-11` | KPI dashboard, tren 6 bulan, peta status unit | `Units`, `Residents`, `Billings` |
| `GET` | `/api/arrears` | Rekap tunggakan per penghuni + rincian tagihan | `Billings`, `Units`, `Residents` |
| `GET` | `/api/health` | Health check untuk AWS ALB & identitas instance | Sistem |
| `POST` | `/api/reset` | Reset data in-memory kembali ke data awal demo | Semua |

---

## Menjalankan Secara Lokal

### 1. Dengan Python Virtual Environment
```bash
cd backend
python -m venv .venv

# Windows PowerShell:
.venv\Scripts\Activate.ps1
# Linux / macOS:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
Buka browser:
- Aplikasi Web: `http://localhost:8000`
- Swagger API Docs: `http://localhost:8000/docs`

### 2. Menjalankan Automated Test (`pytest`)
```bash
cd backend
pytest -v
```

---

## Panduan Deploy ke AWS

### Opsi 1 — AWS EC2 (Ubuntu / Amazon Linux 2023) dengan Nginx + Systemd (Paling Mudah & Gratis Free Tier)
1. Buat instance **EC2** (`t2.micro` atau `t3.micro`) di AWS Console.
2. Pada **Security Group** EC2, buka inbound rule:
   - `SSH (22)` dari IP Anda
   - `HTTP (80)` dari `0.0.0.0/0`
   - (Opsional) `Custom TCP (8000)` jika ingin akses langsung FastAPI.
3. Upload / clone folder proyek ini ke EC2 (misal via `scp` atau `git clone`), lalu jalankan skrip otomatis:
   ```bash
   chmod +x deploy/aws-ec2-setup.sh
   ./deploy/aws-ec2-setup.sh
   ```
4. Akses aplikasi di browser melalui `http://<PUBLIC_IP_EC2>`.

### Opsi 2 — AWS EC2 dengan Docker Compose (Frontend Nginx + Backend FastAPI Terpisah)
1. Instal Docker dan Docker Compose plugin di EC2.
2. Jalankan:
   ```bash
   docker compose up -d --build
   ```
3. Nginx melayani Frontend di port `80` dan meneruskan request `/api/*` ke container FastAPI di port `8000`.

### Opsi 3 — Arsitektur Cloud Terpisah (AWS S3 + EC2 + Application Load Balancer)
Untuk mendemonstrasikan arsitektur terdistribusi / *Horizontal Scaling* pada Tugas 9:
1. **Frontend di Amazon S3 (Static Website Hosting):**
   - Upload isi folder `frontend/` ke bucket S3 yang mengaktifkan *Static Website Hosting*.
   - Di `frontend/config.js` (atau lewat browser console `localStorage.setItem("MYAPART_API_URL", "http://<ALB_DNS_NAME>")`), arahkan URL API ke DNS EC2 / ALB.
2. **Backend di EC2 + Target Group + Application Load Balancer (ALB):**
   - Jalankan beberapa instance EC2 (atau Auto Scaling Group) menjalankan container `Dockerfile` dengan `SERVE_FRONTEND=false`.
   - Atur **ALB Health Check Path** ke `/api/health`.
   - Di pojok kiri bawah aplikasi, indikator **`Instance: <hostname>`** akan menampilkan ID/hostname instance EC2 yang sedang melayani request Anda (terlihat saat Load Balancer membagi trafik antar instance).

> **Catatan tentang `REFERENCE_DATE`:** Secara default `REFERENCE_DATE=2026-11-25` disetel agar perhitungan hari keterlambatan (`15 hari` / `46 hari`) cocok dengan skenario demo & mockup Tugas 9. Ubah ke `REFERENCE_DATE=today` pada environment variable jika ingin memakai tanggal sistem aktual.
