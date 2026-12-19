import io
import json
import math
import os
import re
import time
from datetime import date, datetime, timedelta, timezone

import psycopg
from flask import Flask, jsonify, render_template, request, session
from google import genai
from google.genai import types
from PIL import Image, UnidentifiedImageError
from psycopg.errors import UniqueViolation
from psycopg.rows import dict_row
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__, static_folder="public", static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
import hashlib

_sumber_kunci = os.environ.get("SECRET_KEY") or os.environ.get("DATABASE_URL")
if _sumber_kunci:
    app.secret_key = hashlib.sha256(("dietmate:" + _sumber_kunci).encode()).digest()
else:
    app.secret_key = os.urandom(24)

MODEL_AI = "gemini-3.6-flash"

POLA_USERNAME = re.compile(r"^[a-z0-9_]{3,20}$")

KALORI_PER_KG = 7700
FAKTOR_AKTIVITAS = 1.375
KALORI_MINIMUM = {"L": 1500, "P": 1200}
PAKET_KG = [3.0, 5.0, 8.0]
MODE_DIET = {
    "normal": {"nama": "Normal", "laju": 0.25},
    "sedang": {"nama": "Sedang", "laju": 0.5},
    "intensif": {"nama": "Intensif", "laju": 0.9},
}

CATATAN_DIET = (
    "Angka ini hanya estimasi dan bukan saran medis. Program ini hanya untuk "
    "orang dewasa yang sehat. Jika kamu hamil, sedang sakit, atau pernah "
    "mengalami gangguan makan, konsultasikan dulu dengan dokter atau ahli gizi."
)


def buka_db():
    alamat = os.environ.get("DATABASE_URL")
    if not alamat:
        raise RuntimeError("DATABASE_URL belum diatur di terminal ini.")
    return psycopg.connect(
        alamat,
        row_factory=dict_row,
        prepare_threshold=None,
        connect_timeout=10,
    )


@app.errorhandler(psycopg.Error)
def kesalahan_database(error):
    print("Error database:", error)
    return jsonify({"error": "Database bermasalah. Lihat terminal untuk detailnya."}), 500


@app.errorhandler(RuntimeError)
def kesalahan_konfigurasi(error):
    return jsonify({"error": str(error)}), 500


def ambil_daftar_makanan():
    with buka_db() as koneksi:
        baris = koneksi.execute("SELECT nama FROM makanan ORDER BY nama").fetchall()
    return [b["nama"] for b in baris]


def kenali_makanan(data_gambar, mime_type, daftar_makanan):
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("API key belum diatur di terminal ini.")

    klien = genai.Client(api_key=api_key)

    prompt = (
        "Kamu mengenali makanan dari foto. "
        "Pilih makanan yang terlihat di foto HANYA dari daftar berikut:\n"
        + ", ".join(daftar_makanan)
        + "\n\nJawab hanya dengan JSON berbentuk "
        '{"makanan": [{"nama": "...", "jumlah": 1}]}. '
        "Nama harus persis sama dengan salah satu nama di daftar. "
        "Jumlah adalah perkiraan banyaknya satuan, misalnya tusuk atau potong. "
        'Jika tidak ada makanan dari daftar yang cocok, jawab {"makanan": []}.'
    )

    isi = [
        types.Part.from_bytes(data=data_gambar, mime_type=mime_type),
        prompt,
    ]
    konfigurasi = types.GenerateContentConfig(response_mime_type="application/json")

    respons = None
    jumlah_coba = 3
    for ke in range(jumlah_coba):
        try:
            respons = klien.models.generate_content(
                model=MODEL_AI,
                contents=isi,
                config=konfigurasi,
            )
            break
        except Exception as error:
            kode = getattr(error, "code", None)
            if kode in (429, 500, 503, 504) and ke < jumlah_coba - 1:
                print("AI sibuk (kode", kode, "), mencoba lagi...")
                time.sleep(2 * (ke + 1))
                continue
            raise

    teks = respons.text.strip()
    teks = teks.replace("```json", "").replace("```", "").strip()
    return json.loads(teks)


def bersihkan_hasil(hasil, daftar_makanan):
    if not isinstance(hasil, dict):
        return []

    daftar_valid = {nama.lower(): nama for nama in daftar_makanan}
    bersih = []
    for item in hasil.get("makanan", []):
        if not isinstance(item, dict):
            continue
        nama = str(item.get("nama", "")).strip().lower()
        if nama not in daftar_valid:
            continue
        try:
            jumlah = float(item.get("jumlah", 1))
        except (TypeError, ValueError):
            jumlah = 1
        jumlah = max(1, min(jumlah, 50))
        bersih.append({"nama": daftar_valid[nama], "jumlah": jumlah})
    return bersih


def hitung_kalori(daftar_terdeteksi):
    rincian = []
    total = 0
    lengkap = True

    with buka_db() as koneksi:
        for item in daftar_terdeteksi:
            baris = koneksi.execute(
                "SELECT kalori_per_100g, satuan_porsi, berat_per_satuan, sumber "
                "FROM makanan WHERE nama = %s",
                (item["nama"],),
            ).fetchone()

            kalori_100g = baris["kalori_per_100g"] if baris else None
            satuan = baris["satuan_porsi"] if baris else None
            berat = baris["berat_per_satuan"] if baris else None
            sumber = baris["sumber"] if baris else None

            gram = None
            kalori = None
            if berat and kalori_100g is not None:
                gram = item["jumlah"] * berat
                kalori = gram * kalori_100g / 100
                total += kalori
            else:
                lengkap = False

            rincian.append({
                "nama": item["nama"],
                "jumlah": item["jumlah"],
                "satuan": satuan or "porsi",
                "gram": round(gram) if gram is not None else None,
                "kalori": round(kalori) if kalori is not None else None,
                "sumber": sumber or "",
            })

    return rincian, round(total), lengkap


def buat_akun(username, hash_password):
    with buka_db() as koneksi:
        baris = koneksi.execute(
            "INSERT INTO pengguna (username, password_hash) "
            "VALUES (%s, %s) RETURNING id",
            (username, hash_password),
        ).fetchone()
    return baris["id"]


def cari_akun(username):
    with buka_db() as koneksi:
        return koneksi.execute(
            "SELECT id, password_hash FROM pengguna WHERE username = %s",
            (username,),
        ).fetchone()


def baca_profil(id_pengguna):
    with buka_db() as koneksi:
        return koneksi.execute(
            "SELECT nama, usia, jenis_kelamin, berat_kg, tinggi_cm "
            "FROM profil WHERE id_pengguna = %s",
            (id_pengguna,),
        ).fetchone()


def simpan_profil(id_pengguna, nama, usia, jenis_kelamin, berat, tinggi):
    with buka_db() as koneksi:
        koneksi.execute(
            "INSERT INTO profil "
            "(id_pengguna, nama, usia, jenis_kelamin, berat_kg, tinggi_cm) "
            "VALUES (%s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (id_pengguna) DO UPDATE SET "
            "nama = EXCLUDED.nama, usia = EXCLUDED.usia, "
            "jenis_kelamin = EXCLUDED.jenis_kelamin, "
            "berat_kg = EXCLUDED.berat_kg, tinggi_cm = EXCLUDED.tinggi_cm",
            (id_pengguna, nama, usia, jenis_kelamin, berat, tinggi),
        )
        koneksi.execute(
            "DELETE FROM program_diet WHERE id_pengguna = %s", (id_pengguna,)
        )


def baca_program(id_pengguna):
    with buka_db() as koneksi:
        program = koneksi.execute(
            "SELECT mode, target_kg, berat_awal, hari, defisit, batas_kalori, mulai "
            "FROM program_diet WHERE id_pengguna = %s",
            (id_pengguna,),
        ).fetchone()

    if program is None:
        return None

    program["mulai"] = program["mulai"].isoformat()
    program["nama_mode"] = MODE_DIET.get(program["mode"], {}).get(
        "nama", program["mode"]
    )
    return program


def simpan_program(id_pengguna, paket, berat_awal):
    with buka_db() as koneksi:
        koneksi.execute(
            "INSERT INTO program_diet "
            "(id_pengguna, mode, target_kg, berat_awal, hari, defisit, "
            "batas_kalori, mulai) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (id_pengguna) DO UPDATE SET "
            "mode = EXCLUDED.mode, target_kg = EXCLUDED.target_kg, "
            "berat_awal = EXCLUDED.berat_awal, hari = EXCLUDED.hari, "
            "defisit = EXCLUDED.defisit, batas_kalori = EXCLUDED.batas_kalori, "
            "mulai = EXCLUDED.mulai",
            (
                id_pengguna,
                paket["mode"],
                paket["target_kg"],
                berat_awal,
                paket["hari"],
                paket["defisit"],
                paket["batas_kalori"],
                date.today(),
            ),
        )


def hitung_bmi(berat, tinggi_cm):
    meter = tinggi_cm / 100
    return berat / (meter * meter)


def buat_paket(profil):
    berat = profil["berat_kg"]
    tinggi = profil["tinggi_cm"]
    usia = profil["usia"]
    jk = profil["jenis_kelamin"]

    penyesuaian = 5 if jk == "L" else -161
    bmr = 10 * berat + 6.25 * tinggi - 5 * usia + penyesuaian
    tdee = bmr * FAKTOR_AKTIVITAS
    batas_minimum = KALORI_MINIMUM[jk]
    bmi_sekarang = hitung_bmi(berat, tinggi)

    daftar = []
    for kode, info in MODE_DIET.items():
        for target in PAKET_KG:
            hari = math.ceil(target / info["laju"] * 7)
            defisit = round(target * KALORI_PER_KG / hari)
            batas = round(tdee - defisit)
            bmi_target = hitung_bmi(berat - target, tinggi)

            alasan = ""
            if bmi_sekarang < 18.5:
                alasan = (
                    "BMI kamu saat ini sudah rendah, jadi program "
                    "menurunkan berat badan tidak disarankan."
                )
            elif bmi_target < 18.5:
                alasan = "Berat target akan membuat BMI di bawah batas sehat (18,5)."
            elif batas < batas_minimum:
                alasan = (
                    "Batas kalori hariannya akan di bawah batas aman ("
                    + str(batas_minimum) + " kkal)."
                )

            daftar.append({
                "mode": kode,
                "nama_mode": info["nama"],
                "target_kg": target,
                "hari": hari,
                "defisit": defisit,
                "batas_kalori": batas,
                "tersedia": alasan == "",
                "alasan": alasan,
            })

    return daftar, round(tdee), round(bmi_sekarang, 1)

WIB = timezone(timedelta(hours=7))


def hari_ini():
    return datetime.now(WIB).date()


def simpan_catatan(id_pengguna, daftar, jenis):
    rincian, total, lengkap = hitung_kalori(daftar)
    tanggal = hari_ini()
    bisa_disimpan = [r for r in rincian if r["kalori"] is not None]

    with buka_db() as koneksi:
        for r in bisa_disimpan:
            koneksi.execute(
                "INSERT INTO catatan_makan "
                "(id_pengguna, tanggal, nama, jumlah, satuan, gram, kalori, jenis) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
                (
                    id_pengguna,
                    tanggal,
                    r["nama"],
                    r["jumlah"],
                    r["satuan"],
                    r["gram"],
                    r["kalori"],
                    jenis,
                ),
            )

    return len(bisa_disimpan), len(rincian) - len(bisa_disimpan)


def ringkasan_hari_ini(id_pengguna):
    tanggal = hari_ini()
    with buka_db() as koneksi:
        baris = koneksi.execute(
            "SELECT id, nama, jumlah, satuan, gram, kalori, waktu, jenis "
            "FROM catatan_makan "
            "WHERE id_pengguna = %s AND tanggal = %s "
            "ORDER BY waktu",
            (id_pengguna, tanggal),
        ).fetchall()

    total = round(sum(b["kalori"] for b in baris))
    catatan = []
    for b in baris:
        catatan.append({
            "id": b["id"],
            "nama": b["nama"],
            "jumlah": b["jumlah"],
            "satuan": b["satuan"],
            "gram": round(b["gram"]) if b["gram"] is not None else None,
            "kalori": round(b["kalori"]),
            "jam": b["waktu"].astimezone(WIB).strftime("%H:%M"),
            "jenis": b["jenis"],
        })

    program = baca_program(id_pengguna)
    batas = program["batas_kalori"] if program else None

    return {
        "tanggal": tanggal.isoformat(),
        "total": total,
        "batas": batas,
        "sisa": (batas - total) if batas is not None else None,
        "catatan": catatan,
    }


@app.route("/api/hari-ini")
def api_hari_ini():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401
    return jsonify(ringkasan_hari_ini(id_pengguna))


@app.route("/api/catatan", methods=["POST"])
def api_simpan_catatan():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not isinstance(data.get("makanan"), list):
        return jsonify({"error": "Data tidak valid."}), 400

    daftar = []
    for item in data["makanan"][:20]:
        if not isinstance(item, dict):
            continue
        nama = str(item.get("nama", "")).strip()
        try:
            jumlah = float(item.get("jumlah"))
        except (TypeError, ValueError):
            continue
        if nama and 0.1 <= jumlah <= 50:
            daftar.append({"nama": nama, "jumlah": jumlah})

    if not daftar:
        return jsonify({"error": "Tidak ada makanan yang valid untuk disimpan."}), 400

    jenis = str(data.get("jenis", ""))
    if jenis not in JENIS_MAKAN:
        jenis = jenis_otomatis()

    tersimpan, dilewati = simpan_catatan(id_pengguna, daftar, jenis)
    if tersimpan == 0:
        return jsonify({
            "error": "Data porsi makanan ini belum lengkap, jadi belum bisa disimpan."
        }), 400

    hasil = ringkasan_hari_ini(id_pengguna)
    hasil["dilewati"] = dilewati
    return jsonify(hasil)


@app.route("/api/catatan/<int:id_catatan>", methods=["DELETE"])
def api_hapus_catatan(id_catatan):
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    with buka_db() as koneksi:
        koneksi.execute(
            "DELETE FROM catatan_makan WHERE id = %s AND id_pengguna = %s",
            (id_catatan, id_pengguna),
        )

    return jsonify(ringkasan_hari_ini(id_pengguna))
RENTANG_BERAT = {"7": 7, "30": 30, "90": 90}


def sinkron_berat_profil(koneksi, id_pengguna):
    terbaru = koneksi.execute(
        "SELECT berat_kg FROM berat_log "
        "WHERE id_pengguna = %s ORDER BY tanggal DESC LIMIT 1",
        (id_pengguna,),
    ).fetchone()

    if terbaru is not None:
        berat = terbaru["berat_kg"]
    else:
        program = koneksi.execute(
            "SELECT berat_awal FROM program_diet WHERE id_pengguna = %s",
            (id_pengguna,),
        ).fetchone()
        if program is None:
            return
        berat = program["berat_awal"]

    koneksi.execute(
        "UPDATE profil SET berat_kg = %s WHERE id_pengguna = %s",
        (berat, id_pengguna),
    )


def catat_berat(id_pengguna, tanggal, berat):
    peringatan = ""

    with buka_db() as koneksi:
        sebelumnya = koneksi.execute(
            "SELECT tanggal, berat_kg FROM berat_log "
            "WHERE id_pengguna = %s AND tanggal < %s "
            "ORDER BY tanggal DESC LIMIT 1",
            (id_pengguna, tanggal),
        ).fetchone()

        koneksi.execute(
            "INSERT INTO berat_log (id_pengguna, tanggal, berat_kg) "
            "VALUES (%s, %s, %s) "
            "ON CONFLICT (id_pengguna, tanggal) "
            "DO UPDATE SET berat_kg = EXCLUDED.berat_kg",
            (id_pengguna, tanggal, berat),
        )
        sinkron_berat_profil(koneksi, id_pengguna)

    if sebelumnya is not None:
        hari = (tanggal - sebelumnya["tanggal"]).days
        selisih = berat - sebelumnya["berat_kg"]

        if hari < 7:
            if abs(selisih) > 2:
                peringatan = (
                    "Perubahannya cukup besar untuk waktu yang singkat. "
                    "Pastikan angkanya sudah benar."
                )
        else:
            laju_turun = -selisih / (hari / 7)
            if laju_turun > 1.0:
                peringatan = (
                    "Penurunan beratmu lebih cepat dari batas yang dianjurkan "
                    "(sekitar 1 kg per minggu). Pastikan asupanmu cukup, dan "
                    "konsultasikan ke dokter atau ahli gizi bila kamu merasa "
                    "lemas atau pusing."
                )

    return peringatan


def ambil_berat(id_pengguna, rentang):
    sql = "SELECT id, tanggal, berat_kg FROM berat_log WHERE id_pengguna = %s"
    parameter = [id_pengguna]

    if rentang in RENTANG_BERAT:
        sql += " AND tanggal >= %s"
        parameter.append(hari_ini() - timedelta(days=RENTANG_BERAT[rentang]))
    sql += " ORDER BY tanggal"

    with buka_db() as koneksi:
        baris = koneksi.execute(sql, parameter).fetchall()

    return [
        {
            "id": b["id"],
            "tanggal": b["tanggal"].isoformat(),
            "berat_kg": b["berat_kg"],
        }
        for b in baris
    ]


@app.route("/api/berat", methods=["GET"])
def api_ambil_berat():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    rentang = request.args.get("rentang", "30")
    hasil = {
        "catatan": ambil_berat(id_pengguna, rentang),
        "awal": None,
        "sekarang": None,
        "target": None,
        "progres": 0,
    }

    profil = baca_profil(id_pengguna)
    program = baca_program(id_pengguna)
    if profil is not None and program is not None:
        awal = program["berat_awal"]
        sekarang = profil["berat_kg"]
        target = awal - program["target_kg"]
        progres = round((awal - sekarang) / program["target_kg"] * 100)
        hasil.update({
            "awal": round(awal, 1),
            "sekarang": round(sekarang, 1),
            "target": round(target, 1),
            "progres": max(0, min(100, progres)),
        })

    return jsonify(hasil)


@app.route("/api/berat", methods=["POST"])
def api_catat_berat():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Data tidak valid."}), 400

    try:
        berat = round(float(data.get("berat_kg")), 1)
    except (TypeError, ValueError):
        return jsonify({"error": "Berat badan harus berupa angka."}), 400
    if not 30 <= berat <= 300:
        return jsonify({"error": "Berat badan harus antara 30 dan 300 kg."}), 400

    try:
        tanggal = date.fromisoformat(
            str(data.get("tanggal") or hari_ini().isoformat())
        )
    except ValueError:
        return jsonify({"error": "Tanggal tidak valid."}), 400

    sekarang = hari_ini()
    if tanggal > sekarang + timedelta(days=1):
        return jsonify({"error": "Tanggal tidak boleh di masa depan."}), 400
    if tanggal < sekarang - timedelta(days=365):
        return jsonify({"error": "Tanggal terlalu lama, maksimal 1 tahun ke belakang."}), 400

    peringatan = catat_berat(id_pengguna, tanggal, berat)
    return jsonify({"pesan": "Tersimpan", "peringatan": peringatan})


@app.route("/api/berat/<int:id_berat>", methods=["DELETE"])
def api_hapus_berat(id_berat):
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    with buka_db() as koneksi:
        koneksi.execute(
            "DELETE FROM berat_log WHERE id = %s AND id_pengguna = %s",
            (id_berat, id_pengguna),
        )
        sinkron_berat_profil(koneksi, id_pengguna)

    return jsonify({"pesan": "Dihapus"})

JENIS_MAKAN = ("sarapan", "makan_siang", "makan_malam", "camilan")


def jenis_otomatis():
    sekarang = datetime.now(WIB)
    menit = sekarang.hour * 60 + sekarang.minute
    if 240 <= menit < 630:
        return "sarapan"
    if 630 <= menit < 900:
        return "makan_siang"
    if 900 <= menit < 1050:
        return "camilan"
    if 1050 <= menit < 1350:
        return "makan_malam"
    return "camilan"


@app.route("/api/makanan")
def api_daftar_makanan():
    if session.get("id_pengguna") is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    with buka_db() as koneksi:
        baris = koneksi.execute(
            "SELECT nama, satuan_porsi, berat_per_satuan, kalori_per_100g, sumber "
            "FROM makanan ORDER BY nama"
        ).fetchall()

    hasil = []
    for b in baris:
        berat = b["berat_per_satuan"]
        if not berat or b["kalori_per_100g"] is None:
            continue
        hasil.append({
            "nama": b["nama"],
            "satuan": b["satuan_porsi"] or "porsi",
            "gram": round(berat),
            "kalori": round(berat * b["kalori_per_100g"] / 100),
            "sumber": b["sumber"] or "",
        })

    return jsonify({"makanan": hasil})

RENTANG_RIWAYAT = {"1": 1, "7": 7, "30": 30}


@app.route("/api/riwayat")
def api_riwayat():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    rentang = request.args.get("rentang", "7")
    jumlah_hari = RENTANG_RIWAYAT.get(rentang, 7)
    akhir = hari_ini()
    awal = akhir - timedelta(days=jumlah_hari - 1)

    with buka_db() as koneksi:
        baris = koneksi.execute(
            "SELECT id, tanggal, nama, jumlah, satuan, gram, kalori, waktu, jenis "
            "FROM catatan_makan "
            "WHERE id_pengguna = %s AND tanggal BETWEEN %s AND %s "
            "ORDER BY tanggal DESC, waktu",
            (id_pengguna, awal, akhir),
        ).fetchall()

    per_hari = {}
    for b in baris:
        kunci = b["tanggal"].isoformat()
        hari = per_hari.setdefault(
            kunci, {"tanggal": kunci, "total": 0, "catatan": []}
        )
        hari["total"] += b["kalori"]
        hari["catatan"].append({
            "id": b["id"],
            "nama": b["nama"],
            "jumlah": b["jumlah"],
            "satuan": b["satuan"],
            "gram": round(b["gram"]) if b["gram"] is not None else None,
            "kalori": round(b["kalori"]),
            "jam": b["waktu"].astimezone(WIB).strftime("%H:%M"),
            "jenis": b["jenis"],
        })

    daftar_hari = list(per_hari.values())
    for hari in daftar_hari:
        hari["total"] = round(hari["total"])

    program = baca_program(id_pengguna)
    batas = program["batas_kalori"] if program else None
    hari_aktif = len(daftar_hari)
    total_semua = sum(h["total"] for h in daftar_hari)

    return jsonify({
        "rentang": rentang,
        "jumlah_hari": jumlah_hari,
        "batas": batas,
        "ringkasan": {
            "total_makanan": len(baris),
            "hari_aktif": hari_aktif,
            "rata_kalori": round(total_semua / hari_aktif) if hari_aktif else 0,
        },
        "hari": daftar_hari,
    })

NAMA_HARI = ("Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min")


def desimal(angka, digit=1):
    return f"{angka:.{digit}f}".replace(".", ",")


def hitung_streak(daftar_tanggal, sekarang):
    ada = set(daftar_tanggal)

    hari = sekarang if sekarang in ada else sekarang - timedelta(days=1)
    streak_sekarang = 0
    while hari in ada:
        streak_sekarang += 1
        hari -= timedelta(days=1)

    terpanjang = 0
    jalan = 0
    sebelumnya = None
    for tanggal in sorted(ada):
        if sebelumnya is not None and (tanggal - sebelumnya).days == 1:
            jalan += 1
        else:
            jalan = 1
        terpanjang = max(terpanjang, jalan)
        sebelumnya = tanggal

    return streak_sekarang, terpanjang


def daftar_lencana(total_catatan, hari_aktif, streak_terpanjang, jumlah_berat, progres):
    definisi = [
        ("langkah_pertama", "Langkah Pertama", "Catat makanan pertamamu.", total_catatan, 1),
        ("pemula_diet", "Pemula Diet", "Aktif mencatat selama 3 hari.", hari_aktif, 3),
        ("konsisten", "Konsisten", "Mencatat 7 hari berturut-turut.", streak_terpanjang, 7),
        ("kebiasaan_sehat", "Kebiasaan Sehat", "Aktif mencatat selama 30 hari.", hari_aktif, 30),
        ("penjelajah_makanan", "Penjelajah Makanan", "Mencatat 50 makanan.", total_catatan, 50),
        ("rajin_menimbang", "Rajin Menimbang", "Mencatat berat badan 4 kali.", jumlah_berat, 4),
        ("setengah_jalan", "Setengah Jalan", "Mencapai 50% menuju target beratmu.", progres, 50),
        ("target_tercapai", "Target Tercapai", "Mencapai target berat dalam programmu.", progres, 100),
    ]
    return [
        {
            "kode": kode,
            "nama": nama,
            "deskripsi": deskripsi,
            "nilai": min(nilai, target),
            "target": target,
            "terbuka": nilai >= target,
        }
        for kode, nama, deskripsi, nilai, target in definisi
    ]


@app.route("/api/konsistensi")
def api_konsistensi():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    sekarang = hari_ini()

    with buka_db() as koneksi:
        baris_tanggal = koneksi.execute(
            "SELECT DISTINCT tanggal FROM catatan_makan WHERE id_pengguna = %s",
            (id_pengguna,),
        ).fetchall()
        total_catatan = koneksi.execute(
            "SELECT COUNT(*) AS n FROM catatan_makan WHERE id_pengguna = %s",
            (id_pengguna,),
        ).fetchone()["n"]
        jumlah_berat = koneksi.execute(
            "SELECT COUNT(*) AS n FROM berat_log WHERE id_pengguna = %s",
            (id_pengguna,),
        ).fetchone()["n"]

    daftar_tanggal = [b["tanggal"] for b in baris_tanggal]
    streak_sekarang, streak_terpanjang = hitung_streak(daftar_tanggal, sekarang)
    hari_aktif = len(daftar_tanggal)

    progres = 0
    profil = baca_profil(id_pengguna)
    program = baca_program(id_pengguna)
    if profil is not None and program is not None:
        progres = round(
            (program["berat_awal"] - profil["berat_kg"]) / program["target_kg"] * 100
        )
        progres = max(0, min(100, progres))

    senin = sekarang - timedelta(days=sekarang.weekday())
    aktif = set(daftar_tanggal)
    minggu_ini = []
    for i in range(7):
        tanggal = senin + timedelta(days=i)
        minggu_ini.append({
            "tanggal": tanggal.isoformat(),
            "label": NAMA_HARI[i],
            "aktif": tanggal in aktif,
            "hari_ini": tanggal == sekarang,
            "depan": tanggal > sekarang,
        })

    return jsonify({
        "streak_sekarang": streak_sekarang,
        "streak_terpanjang": streak_terpanjang,
        "total_hari_aktif": hari_aktif,
        "minggu_ini": minggu_ini,
        "lencana": daftar_lencana(
            total_catatan, hari_aktif, streak_terpanjang, jumlah_berat, progres
        ),
    })


@app.route("/api/rekap")
def api_rekap():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    try:
        minggu = int(request.args.get("minggu", "0"))
    except ValueError:
        minggu = 0
    minggu = max(0, min(minggu, 8))

    sekarang = hari_ini()
    senin = sekarang - timedelta(days=sekarang.weekday() + 7 * minggu)
    akhir_minggu = senin + timedelta(days=6)
    batas_data = min(akhir_minggu, sekarang)
    hari_berjalan = (batas_data - senin).days + 1

    with buka_db() as koneksi:
        baris = koneksi.execute(
            "SELECT tanggal, SUM(kalori) AS total, COUNT(*) AS jumlah "
            "FROM catatan_makan "
            "WHERE id_pengguna = %s AND tanggal BETWEEN %s AND %s "
            "GROUP BY tanggal",
            (id_pengguna, senin, akhir_minggu),
        ).fetchall()
        sebelum = koneksi.execute(
            "SELECT berat_kg FROM berat_log "
            "WHERE id_pengguna = %s AND tanggal < %s "
            "ORDER BY tanggal DESC LIMIT 1",
            (id_pengguna, senin),
        ).fetchone()
        dalam = koneksi.execute(
            "SELECT berat_kg FROM berat_log "
            "WHERE id_pengguna = %s AND tanggal BETWEEN %s AND %s "
            "ORDER BY tanggal",
            (id_pengguna, senin, akhir_minggu),
        ).fetchall()

    per_tanggal = {b["tanggal"]: b for b in baris}
    daftar_hari = []
    hari_aktif = 0
    total_semua = 0
    total_makanan = 0
    for i in range(7):
        tanggal = senin + timedelta(days=i)
        b = per_tanggal.get(tanggal)
        total = round(b["total"]) if b else 0
        jumlah = b["jumlah"] if b else 0
        daftar_hari.append({
            "tanggal": tanggal.isoformat(),
            "label": NAMA_HARI[i],
            "total": total,
            "jumlah": jumlah,
            "depan": tanggal > sekarang,
        })
        if b:
            hari_aktif += 1
            total_semua += total
            total_makanan += jumlah

    rata_kalori = round(total_semua / hari_aktif) if hari_aktif else 0

    perubahan = None
    if dalam:
        akhir = dalam[-1]["berat_kg"]
        if sebelum is not None:
            perubahan = round(akhir - sebelum["berat_kg"], 1)
        elif len(dalam) >= 2:
            perubahan = round(akhir - dalam[0]["berat_kg"], 1)

    profil = baca_profil(id_pengguna)
    program = baca_program(id_pengguna)
    batas = program["batas_kalori"] if program else None
    minimum = 1500 if profil is not None and profil["jenis_kelamin"] == "L" else 1200

    peringatan = []
    umpan_balik = []

    if perubahan is not None and perubahan < -1.0:
        peringatan.append(
            f"Beratmu turun {desimal(-perubahan)} kg dalam seminggu. Itu cukup cepat. "
            "Pastikan asupanmu cukup, dan konsultasikan ke dokter atau ahli gizi "
            "bila kamu merasa lemas atau pusing."
        )
    if hari_aktif >= 3 and rata_kalori < minimum:
        peringatan.append(
            f"Rata-rata kalori yang tercatat ({rata_kalori} kkal) cukup rendah. "
            "Kalau itu memang semua yang kamu makan, pastikan asupanmu cukup. "
            "Kalau belum semua tercatat, tidak apa-apa."
        )

    if hari_aktif == 0:
        umpan_balik.append(
            "Belum ada catatan di minggu ini. Tidak apa-apa, kamu bisa mulai kapan saja."
            if minggu == 0
            else "Tidak ada catatan makan di minggu itu."
        )
    elif peringatan:
        umpan_balik.append(f"Kamu mencatat {hari_aktif} dari {hari_berjalan} hari.")
    elif hari_aktif == hari_berjalan:
        umpan_balik.append(
            f"Luar biasa! Kamu mencatat setiap hari ({hari_aktif} dari {hari_berjalan} hari)."
        )
    elif hari_aktif / hari_berjalan >= 0.6:
        umpan_balik.append(
            f"Bagus! Kamu mencatat {hari_aktif} dari {hari_berjalan} hari. Pertahankan ritmenya."
        )
    else:
        umpan_balik.append(
            f"Kamu sudah mulai: {hari_aktif} dari {hari_berjalan} hari tercatat. "
            "Coba tambah satu hari lagi berikutnya."
        )

    if perubahan is not None and perubahan >= -1.0:
        if perubahan <= -0.1:
            umpan_balik.append(f"Berat badanmu turun {desimal(-perubahan)} kg minggu ini.")
        elif perubahan >= 0.1:
            umpan_balik.append(
                f"Berat badanmu naik {desimal(perubahan)} kg. Itu wajar, berat badan bisa "
                "naik turun. Lihat tren beberapa minggu."
            )
        else:
            umpan_balik.append("Berat badanmu stabil minggu ini.")
    elif perubahan is None and hari_aktif > 0 and minggu == 0:
        umpan_balik.append("Jangan lupa menimbang berat badan seminggu sekali.")

    return jsonify({
        "minggu": minggu,
        "senin": senin.isoformat(),
        "akhir_minggu": akhir_minggu.isoformat(),
        "batas": batas,
        "hari": daftar_hari,
        "ringkasan": {
            "hari_aktif": hari_aktif,
            "hari_berjalan": hari_berjalan,
            "total_makanan": total_makanan,
            "rata_kalori": rata_kalori,
            "perubahan_berat": perubahan,
        },
        "umpan_balik": umpan_balik,
        "peringatan": peringatan,
    })

@app.route("/")
def beranda():
    return render_template("index.html")


@app.route("/api/daftar", methods=["POST"])
def daftar():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Data tidak valid."}), 400

    username = str(data.get("username", "")).strip().lower()
    password = str(data.get("password", ""))

    if not POLA_USERNAME.match(username):
        return jsonify({
            "error": "Username 3-20 karakter: huruf kecil, angka, atau garis bawah."
        }), 400
    if len(password) < 8 or len(password) > 128:
        return jsonify({"error": "Password minimal 8 karakter."}), 400

    try:
        id_pengguna = buat_akun(username, generate_password_hash(password))
    except UniqueViolation:
        return jsonify({"error": "Username sudah dipakai."}), 409

    session.clear()
    session["id_pengguna"] = id_pengguna
    session["username"] = username
    return jsonify({"username": username}), 201


@app.route("/api/masuk", methods=["POST"])
def masuk():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Data tidak valid."}), 400

    username = str(data.get("username", "")).strip().lower()
    password = str(data.get("password", ""))

    akun = cari_akun(username)
    if akun is None or not check_password_hash(akun["password_hash"], password):
        return jsonify({"error": "Username atau password salah."}), 401

    session.clear()
    session["id_pengguna"] = akun["id"]
    session["username"] = username
    return jsonify({"username": username})


@app.route("/api/keluar", methods=["POST"])
def keluar():
    session.clear()
    return jsonify({"pesan": "Berhasil keluar."})


@app.route("/api/saya")
def saya():
    return jsonify({"username": session.get("username")})


@app.route("/api/profil", methods=["GET"])
def api_ambil_profil():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401
    return jsonify({"profil": baca_profil(id_pengguna)})


@app.route("/api/profil", methods=["POST"])
def api_simpan_profil():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Data tidak valid."}), 400

    nama = str(data.get("nama", "")).strip()
    jenis_kelamin = str(data.get("jenis_kelamin", "")).strip().upper()

    try:
        usia = int(data.get("usia"))
        berat = float(data.get("berat_kg"))
        tinggi = float(data.get("tinggi_cm"))
    except (TypeError, ValueError):
        return jsonify({"error": "Usia, berat, dan tinggi harus berupa angka."}), 400

    if not 1 <= len(nama) <= 50:
        return jsonify({"error": "Nama harus 1 sampai 50 karakter."}), 400
    if jenis_kelamin not in ("L", "P"):
        return jsonify({"error": "Pilih jenis kelamin."}), 400
    if usia < 18:
        return jsonify({
            "error": "Program diet hanya untuk pengguna berusia 18 tahun ke atas."
        }), 400
    if usia > 80:
        return jsonify({
            "error": "Untuk usia di atas 80 tahun, konsultasikan dulu dengan dokter."
        }), 400
    if not 30 <= berat <= 300:
        return jsonify({"error": "Berat badan harus antara 30 dan 300 kg."}), 400
    if not 120 <= tinggi <= 230:
        return jsonify({"error": "Tinggi badan harus antara 120 dan 230 cm."}), 400

    simpan_profil(id_pengguna, nama, usia, jenis_kelamin, berat, tinggi)
    return jsonify({"profil": baca_profil(id_pengguna)})


@app.route("/api/paket")
def api_ambil_paket():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    profil = baca_profil(id_pengguna)
    if profil is None:
        return jsonify({"error": "Isi data diri dulu."}), 400

    daftar_paket, tdee, bmi = buat_paket(profil)
    return jsonify({
        "tdee": tdee,
        "bmi": bmi,
        "batas_minimum": KALORI_MINIMUM[profil["jenis_kelamin"]],
        "paket": daftar_paket,
        "catatan": CATATAN_DIET,
    })


@app.route("/api/program", methods=["GET"])
def api_ambil_program():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401
    return jsonify({"program": baca_program(id_pengguna)})


@app.route("/api/program", methods=["POST"])
def api_pilih_program():
    id_pengguna = session.get("id_pengguna")
    if id_pengguna is None:
        return jsonify({"error": "Silakan masuk dulu."}), 401

    profil = baca_profil(id_pengguna)
    if profil is None:
        return jsonify({"error": "Isi data diri dulu."}), 400

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Data tidak valid."}), 400

    mode = str(data.get("mode", ""))
    try:
        target = float(data.get("target_kg"))
    except (TypeError, ValueError):
        return jsonify({"error": "Target tidak valid."}), 400

    daftar_paket, tdee, bmi = buat_paket(profil)
    cocok = [p for p in daftar_paket if p["mode"] == mode and p["target_kg"] == target]
    if not cocok:
        return jsonify({"error": "Paket tidak dikenal."}), 400

    paket = cocok[0]
    if not paket["tersedia"]:
        return jsonify({"error": paket["alasan"]}), 400

    simpan_program(id_pengguna, paket, profil["berat_kg"])
    return jsonify({"program": baca_program(id_pengguna)})


@app.route("/api/analisis", methods=["POST"])
def analisis():
    if "id_pengguna" not in session:
        return jsonify({"error": "Silakan masuk dulu untuk memakai fitur ini."}), 401

    file = request.files.get("foto")
    if file is None:
        return jsonify({"error": "Tidak ada foto yang dikirim."}), 400

    data = file.read()

    try:
        gambar = Image.open(io.BytesIO(data))
        lebar, tinggi = gambar.size
        format_gambar = gambar.format
    except UnidentifiedImageError:
        return jsonify({"error": "File yang dikirim bukan gambar yang valid."}), 400

    mime_type = Image.MIME.get(format_gambar, "image/webp")

    daftar_makanan = ambil_daftar_makanan()
    if not daftar_makanan:
        return jsonify({"error": "Daftar makanan di database masih kosong."}), 500

    try:
        hasil_mentah = kenali_makanan(data, mime_type, daftar_makanan)
    except RuntimeError as error:
        return jsonify({"error": str(error)}), 500
    except Exception as error:
        print("Error AI:", error)
        return jsonify({"error": "AI gagal merespons. Lihat terminal untuk detailnya."}), 502

    makanan = bersihkan_hasil(hasil_mentah, daftar_makanan)
    rincian, total_kalori, lengkap = hitung_kalori(makanan)

    return jsonify({
        "pesan": "Foto diterima server",
        "format": format_gambar,
        "lebar": lebar,
        "tinggi": tinggi,
        "ukuran_kb": round(len(data) / 1024, 1),
        "makanan": rincian,
        "total_kalori": total_kalori,
        "data_lengkap": lengkap,
    })


if __name__ == "__main__":
    if os.environ.get("AKSES_JARINGAN") == "1":
        app.run(host="0.0.0.0", port=5000, debug=False)
    else:
        app.run(debug=True)