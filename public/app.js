(function () {
    const $ = function (id) { return document.getElementById(id); };

    const JENIS = [
        { kode: "sarapan", nama: "Sarapan", warna: "#e8a13a" },
        { kode: "makan_siang", nama: "Makan Siang", warna: "#65b88a" },
        { kode: "makan_malam", nama: "Makan Malam", warna: "#b9c0bb" },
        { kode: "camilan", nama: "Camilan", warna: "#d9776b" }
    ];

    const HALAMAN = {
        beranda: "Ringkasan Hari Ini",
        makanan: "Catatan Makanan",
        progres: "Progres Tubuh"
    };

    const INFO_MODE = {
        normal: { nama: "Normal", tagline: "Santai dan fleksibel", laju: "±0,25 kg per minggu", ikon: "daun" },
        sedang: { nama: "Sedang", tagline: "Seimbang dan terstruktur", laju: "±0,5 kg per minggu", ikon: "grafik" },
        intensif: { nama: "Intensif", tagline: "Lebih cepat, dengan pemantauan lebih ketat", laju: "±0,9 kg per minggu", ikon: "percik" }
    };

    const TIPS = [
        "Catat makananmu segera setelah makan supaya tidak lupa.",
        "Minum air putih yang cukup sepanjang hari.",
        "Makan perlahan membantu kamu menikmati makanan.",
        "Tidur yang cukup juga bagian dari hidup sehat."
    ];

    const state = { username: "", profil: null, program: null, hariIni: null };
    let hasilPindai = [];
    let daftarMakanan = [];
    let timerToast = null;
    let penyelesaiKonfirmasi = null;

    const layarMuat = $("layar-muat");
    const layarAuth = $("layar-auth");
    const layarOnboarding = $("layar-onboarding");
    const aplikasi = $("aplikasi");
    const pesanAkun = $("pesan-akun");

    const penandaLangkah = $("penanda-langkah");
    const langkahProfil = $("langkah-profil");
    const langkahProgram = $("langkah-program");
    const formProfil = $("form-profil");
    const pesanProfil = $("pesan-profil");
    const kolomNama = $("profil-nama");
    const kolomUsia = $("profil-usia");
    const kolomJk = $("profil-jk");
    const kolomBerat = $("profil-berat");
    const kolomTinggi = $("profil-tinggi");
    const infoPaket = $("info-paket");
    const daftarPaket = $("daftar-paket");
    const pesanDiet = $("pesan-diet");
    const catatanDiet = $("catatan-diet");

    const judulHalaman = $("judul-halaman");
    const avatar = $("avatar");
    const tipsTeks = $("tips-teks");
    const toast = $("toast");
    const tombolPindai = $("tombol-pindai");
    const drawerProfil = $("drawer-profil");

    const sapaTeks = $("sapa-teks");
    const tanggalTeks = $("tanggal-teks");
    const statusKalori = $("status-kalori");
    const pilPersen = $("pil-persen");
    const ringIsi = $("ring-isi");
    const ringAngka = $("ring-angka");
    const ringBatas = $("ring-batas");
    const infoKonsumsi = $("info-konsumsi");
    const infoSisa = $("info-sisa");
    const peringatanKalori = $("peringatan-kalori");
    const beratJudul = $("berat-judul");
    const beratAwal = $("berat-awal");
    const beratSekarang = $("berat-sekarang");
    const beratTarget = $("berat-target");
    const daftarJenis = $("daftar-jenis");

    const kartuJenis = $("kartu-jenis");
    const rangkumanAngka = $("rangkuman-angka");
    const barMakanan = $("bar-makanan");
    const daftarCatatan = $("daftar-catatan");

    const progSekarang = $("prog-sekarang");
    const progTurun = $("prog-turun");
    const progTarget = $("prog-target");
    const progSisa = $("prog-sisa");
    const progHariKe = $("prog-hari-ke");
    const progHariSub = $("prog-hari-sub");
    const progJudul = $("prog-judul");
    const progRingkas = $("prog-ringkas");
    const progBatasAngka = $("prog-batas-angka");
    const progDefisit = $("prog-defisit");
    const progMulai = $("prog-mulai");
    const progHariBar = $("prog-hari-bar");
    const progHariTeks = $("prog-hari-teks");
    const infoTdeeProgres = $("info-tdee-progres");
    const daftarPaketProgres = $("daftar-paket-progres");
    const pesanProgram = $("pesan-program");
    const catatanProgram = $("catatan-program");

    const profilAvatar = $("profil-avatar");
    const profilJudulNama = $("profil-judul-nama");
    const profilUsername = $("profil-username");
    const profilPilProgram = $("profil-pil-program");
    const ringkasanProfil = $("ringkasan-profil");
    const dataUsia = $("data-usia");
    const dataJk = $("data-jk");
    const dataBerat = $("data-berat");
    const dataTinggi = $("data-tinggi");
    const tombolEditProfil = $("tombol-edit-profil");
    const formEdit = $("form-edit-profil");
    const editNama = $("edit-nama");
    const editUsia = $("edit-usia");
    const editJk = $("edit-jk");
    const editBerat = $("edit-berat");
    const editTinggi = $("edit-tinggi");
    const pesanEdit = $("pesan-edit");

    const kartuHasil = $("kartu-hasil");
    const daftarHasil = $("daftar-hasil");
    const totalHasil = $("total-hasil");
    const tombolTambah = $("tombol-tambah");
    const pesanSimpan = $("pesan-simpan");
    const hasilMakanan = $("hasil-makanan");
    const areaHasil = $("area-hasil");
    const pilihJenis = $("pilih-jenis");
    const pilihManual = $("pilih-manual");

    function angka(n, desimal) {
        const d = desimal || 0;
        return Number(n).toLocaleString("id-ID", {
            minimumFractionDigits: d,
            maximumFractionDigits: d
        });
    }

    function namaDepan(nama) {
        return String(nama).trim().split(/\s+/)[0] || "";
    }

    function inisial(nama) {
        return String(nama).trim().split(/\s+/).slice(0, 2).map(function (k) {
            return k.charAt(0).toUpperCase();
        }).join("");
    }

    function jenisDariJam(jam) {
        const bagian = String(jam).split(":");
        const menit = Number(bagian[0]) * 60 + Number(bagian[1]);
        if (menit >= 240 && menit < 630) { return "sarapan"; }
        if (menit >= 630 && menit < 900) { return "makan_siang"; }
        if (menit >= 900 && menit < 1050) { return "camilan"; }
        if (menit >= 1050 && menit < 1350) { return "makan_malam"; }
        return "camilan";
    }

    function jamSekarang() {
        const d = new Date();
        return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    }

    function kelompokkan(catatan) {
        const hasil = {};
        JENIS.forEach(function (j) {
            hasil[j.kode] = { total: 0, nama: [] };
        });
        catatan.forEach(function (c) {
            const kode = c.jenis && hasil[c.jenis] ? c.jenis : jenisDariJam(c.jam);
            const grup = hasil[kode];
            grup.total += c.kalori;
            grup.nama.push(c.nama);
        });
        return hasil;
    }

    function buatIkon(nama) {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("class", "ikon");
        const pakai = document.createElementNS("http://www.w3.org/2000/svg", "use");
        pakai.setAttribute("href", "#i-" + nama);
        svg.appendChild(pakai);
        return svg;
    }

    function tampilToast(teks) {
        toast.textContent = teks;
        toast.classList.add("tampil");
        clearTimeout(timerToast);
        timerToast = setTimeout(function () {
            toast.classList.remove("tampil");
        }, 3200);
    }

    function bunyiPeringatan() {
        try {
            const Konteks = window.AudioContext || window.webkitAudioContext;
            if (!Konteks) { return; }
            const konteks = new Konteks();
            const osilator = konteks.createOscillator();
            const volume = konteks.createGain();
            osilator.type = "sine";
            osilator.frequency.value = 660;
            volume.gain.value = 0.15;
            osilator.connect(volume);
            volume.connect(konteks.destination);
            osilator.start();
            osilator.stop(konteks.currentTime + 0.35);
            osilator.onended = function () { konteks.close(); };
        } catch (error) {
            return;
        }
    }

    async function api(alamat, opsi) {
        const respons = await fetch(alamat, opsi);
        const data = await respons.json().catch(function () { return {}; });
        if (respons.status === 401) {
            tampilkanLayar("auth");
        }
        return { ok: respons.ok, status: respons.status, data: data };
    }

    function tampilkanLayar(nama) {
        layarMuat.hidden = nama !== "muat";
        layarAuth.hidden = nama !== "auth";
        layarOnboarding.hidden = nama !== "onboarding";
        aplikasi.hidden = nama !== "aplikasi";
        if (nama !== "aplikasi") {
            if (typeof tutupKamera === "function") { tutupKamera(); }
            tutupModal("modal-pindai");
            tutupModal("modal-berat");
            tutupDrawerProfil();
        }
    }

    /* ---------- Jendela (modal) dan panel profil ---------- */

    function bukaModal(id) {
        $(id).hidden = false;
        document.body.classList.add("modal-terbuka");
    }

    function tutupModal(id) {
        $(id).hidden = true;
        if (document.querySelectorAll(".modal:not([hidden])").length === 0 && drawerProfil.hidden) {
            document.body.classList.remove("modal-terbuka");
        }
    }

    function bukaDrawerProfil() {
        renderProfil();
        drawerProfil.hidden = false;
        document.body.classList.add("modal-terbuka");
    }

    function tutupDrawerProfil() {
        if (drawerProfil.hidden) { return; }
        drawerProfil.hidden = true;
        if (document.querySelectorAll(".modal:not([hidden])").length === 0) {
            document.body.classList.remove("modal-terbuka");
        }
    }

    function konfirmasi(judul, baris, labelOk) {
        return new Promise(function (selesai) {
            $("konfirmasi-judul").textContent = judul;
            const wadah = $("konfirmasi-isi");
            wadah.textContent = "";
            baris.forEach(function (teks) {
                const p = document.createElement("p");
                p.textContent = teks;
                wadah.appendChild(p);
            });
            $("konfirmasi-ok").textContent = labelOk || "Lanjutkan";
            penyelesaiKonfirmasi = selesai;
            bukaModal("modal-konfirmasi");
        });
    }

    function selesaikanKonfirmasi(hasil) {
        if (!penyelesaiKonfirmasi) { return; }
        const fungsi = penyelesaiKonfirmasi;
        penyelesaiKonfirmasi = null;
        tutupModal("modal-konfirmasi");
        fungsi(hasil);
    }

    /* ---------- Masuk dan onboarding ---------- */

    async function mulai() {
        tampilkanLayar("muat");
        try {
            const sesi = await fetch("/api/saya").then(function (r) { return r.json(); });
            if (!sesi.username) {
                tampilkanLayar("auth");
                return;
            }
            state.username = sesi.username;
            await muatData();
        } catch (error) {
            tampilkanLayar("auth");
            pesanAkun.textContent = "Tidak bisa terhubung ke server.";
        }
    }

    async function muatData() {
        const profil = await api("/api/profil");
        if (!profil.ok) { return; }
        state.profil = profil.data.profil;

        if (!state.profil) {
            tampilkanOnboardingProfil(null);
            return;
        }

        const program = await api("/api/program");
        state.program = program.data.program;

        if (!state.program) {
            await tampilkanOnboardingProgram();
            return;
        }
        await masukAplikasi();
    }

    function tampilkanOnboardingProfil(profil) {
        tampilkanLayar("onboarding");
        langkahProfil.hidden = false;
        langkahProgram.hidden = true;
        penandaLangkah.textContent = "Langkah 1 dari 2";
        pesanProfil.textContent = "";

        if (profil) {
            kolomNama.value = profil.nama;
            kolomUsia.value = profil.usia;
            kolomJk.value = profil.jenis_kelamin;
            kolomBerat.value = profil.berat_kg;
            kolomTinggi.value = profil.tinggi_cm;
        }
    }

    function isiPaket(wadah, data, program, dariProgres) {
        wadah.textContent = "";

        const perMode = {};
        data.paket.forEach(function (paket) {
            if (!perMode[paket.mode]) { perMode[paket.mode] = []; }
            perMode[paket.mode].push(paket);
        });

        ["normal", "sedang", "intensif"].forEach(function (kode) {
            const daftar = perMode[kode];
            if (!daftar) { return; }
            const info = INFO_MODE[kode];

            const kartu = document.createElement("div");
            kartu.className = "mode-kartu mode-" + kode;
            const modeAktif = program && program.mode === kode;
            if (modeAktif) { kartu.classList.add("aktif"); }

            const kepala = document.createElement("div");
            kepala.className = "mode-kepala";
            const ikon = document.createElement("span");
            ikon.className = "mode-ikon";
            ikon.appendChild(buatIkon(info.ikon));
            const judul = document.createElement("div");
            const nama = document.createElement("h3");
            nama.textContent = info.nama;
            const tagline = document.createElement("p");
            tagline.textContent = info.tagline;
            judul.append(nama, tagline);
            kepala.append(ikon, judul);
            if (modeAktif) {
                const pil = document.createElement("span");
                pil.className = "pil";
                pil.textContent = "Program aktif";
                kepala.appendChild(pil);
            }
            kartu.appendChild(kepala);

            const meta = document.createElement("p");
            meta.className = "mode-meta";
            meta.textContent = "Laju turun " + info.laju;
            kartu.appendChild(meta);

            const wadahTombol = document.createElement("div");
            wadahTombol.className = "daftar-tombol";
            const alasanTampil = [];

            daftar.forEach(function (paket) {
                const tombol = document.createElement("button");
                tombol.type = "button";
                tombol.className = "tombol-paket";
                const besar = document.createElement("strong");
                besar.textContent = "Turun " + paket.target_kg + " kg";
                const kecil = document.createElement("small");
                kecil.textContent = paket.hari + " hari · " + angka(paket.batas_kalori) + " kkal/hari";
                tombol.append(besar, kecil);

                const dipakai = program && program.mode === paket.mode && program.target_kg === paket.target_kg;
                if (dipakai) {
                    tombol.classList.add("aktif");
                    tombol.disabled = true;
                    kecil.textContent += " · dipakai";
                } else if (paket.tersedia) {
                    tombol.addEventListener("click", function () {
                        pilihProgram(paket, dariProgres);
                    });
                } else {
                    tombol.disabled = true;
                    if (alasanTampil.indexOf(paket.alasan) === -1) {
                        alasanTampil.push(paket.alasan);
                    }
                }
                wadahTombol.appendChild(tombol);
            });
            kartu.appendChild(wadahTombol);

            alasanTampil.forEach(function (alasan) {
                const teks = document.createElement("p");
                teks.className = "alasan-paket";
                teks.textContent = "Tidak tersedia untukmu: " + alasan;
                kartu.appendChild(teks);
            });

            wadah.appendChild(kartu);
        });
    }

    async function pilihProgram(paket, dariProgres) {
        const ya = await konfirmasi(
            "Pilih program " + paket.nama_mode + "?",
            [
                "Turun " + paket.target_kg + " kg dalam " + paket.hari + " hari.",
                "Batas kalori harian: " + angka(paket.batas_kalori) + " kkal.",
                "Angka ini estimasi dan bukan saran medis."
            ],
            "Ya, pilih program ini"
        );
        if (!ya) { return; }

        const pesan = dariProgres ? pesanProgram : pesanDiet;
        pesan.textContent = "";

        try {
            const hasil = await api("/api/program", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mode: paket.mode, target_kg: paket.target_kg })
            });
            if (!hasil.ok) {
                pesan.textContent = hasil.data.error || "Gagal memilih program.";
                return;
            }

            tampilToast("Program diperbarui");
            if (dariProgres) {
                state.program = hasil.data.program;
                isiKepala();
                await muatHariIni();
                renderProgres();
                await muatPaketProgres();
            } else {
                await muatData();
            }
        } catch (error) {
            pesan.textContent = "Tidak bisa terhubung ke server.";
        }
    }

    async function tampilkanOnboardingProgram() {
        tampilkanLayar("onboarding");
        langkahProfil.hidden = true;
        langkahProgram.hidden = false;
        penandaLangkah.textContent = "Langkah 2 dari 2";
        pesanDiet.textContent = "";
        daftarPaket.textContent = "";

        const hasil = await api("/api/paket");
        if (!hasil.ok) {
            pesanDiet.textContent = hasil.data.error || "Gagal memuat paket.";
            return;
        }

        infoPaket.textContent =
            "Perkiraan kebutuhan kalori harianmu: " + angka(hasil.data.tdee) +
            " kkal. BMI: " + hasil.data.bmi + ".";
        catatanDiet.textContent = hasil.data.catatan;
        isiPaket(daftarPaket, hasil.data, null, false);
    }

    /* ---------- Aplikasi ---------- */

    function isiKepala() {
        avatar.textContent = inisial(state.profil.nama);
    }

    async function masukAplikasi() {
        tampilkanLayar("aplikasi");
        isiKepala();
        await muatHariIni();
        arahkan();
    }

    function arahkan() {
        let nama = (window.location.hash || "").replace("#/", "");
        if (!HALAMAN[nama]) { nama = "beranda"; }

        document.querySelectorAll(".halaman").forEach(function (h) {
            h.hidden = h.dataset.halaman !== nama;
        });
        document.querySelectorAll(".nav-item").forEach(function (a) {
            a.classList.toggle("aktif", a.dataset.nav === nama);
        });
        judulHalaman.textContent = HALAMAN[nama];
        tombolPindai.hidden = nama !== "beranda";

        if (nama === "beranda" || nama === "makanan") { muatHariIni(); }
        if (nama === "progres") {
            renderProgres();
            muatPaketProgres();
        }
        window.scrollTo(0, 0);
    }

    async function muatHariIni() {
        try {
            const hasil = await api("/api/hari-ini");
            if (hasil.ok) {
                state.hariIni = hasil.data;
                renderBeranda();
                renderMakanan();
            }
        } catch (error) {
            return;
        }
    }

    function renderBeranda() {
        const profil = state.profil;
        const program = state.program;
        const hari = state.hariIni;
        if (!profil || !program || !hari) { return; }

        const jam = new Date().getHours();
        const sapa = jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang" : jam < 18 ? "Selamat sore" : "Selamat malam";
        sapaTeks.textContent = sapa + ", " + namaDepan(profil.nama);
        tanggalTeks.textContent = new Date().toLocaleDateString("id-ID", {
            weekday: "long", day: "numeric", month: "long", year: "numeric"
        });

        const batas = hari.batas || program.batas_kalori;
        const persen = batas ? Math.round((hari.total / batas) * 100) : 0;
        const keliling = 2 * Math.PI * 52;

        ringIsi.style.strokeDasharray = String(keliling);
        ringIsi.style.strokeDashoffset = String(keliling * (1 - Math.min(100, persen) / 100));
        ringIsi.setAttribute("class", "ring-isi");
        ringAngka.textContent = angka(hari.total);
        ringBatas.textContent = "dari " + angka(batas) + " kkal";
        pilPersen.textContent = persen + "% tercapai";
        infoKonsumsi.textContent = angka(hari.total) + " kkal";
        infoSisa.textContent = angka(Math.max(0, batas - hari.total)) + " kkal";

        peringatanKalori.hidden = true;
        if (persen >= 100) {
            ringIsi.classList.add("lewat");
            statusKalori.textContent = "Batas hari ini tercapai";
            peringatanKalori.textContent =
                "Batas kalori hari ini sudah tercapai. Tidak apa-apa. Besok kamu bisa mulai lagi dengan porsi yang seimbang.";
            peringatanKalori.hidden = false;
        } else if (persen >= 90) {
            ringIsi.classList.add("hampir");
            statusKalori.textContent = "Hampir mencapai batas";
            peringatanKalori.textContent = "Kamu hampir mencapai batas kalori hari ini.";
            peringatanKalori.hidden = false;
        } else {
            statusKalori.textContent = "Tetap dalam batasmu";
        }

        const awal = program.berat_awal;
        const sekarang = profil.berat_kg;
        const target = awal - program.target_kg;
        const turun = Math.max(0, awal - sekarang);
        beratJudul.textContent = turun > 0 ? "Turun " + angka(turun, 1) + " kg" : "Awal perjalananmu";
        beratAwal.textContent = angka(awal, 1) + " kg";
        beratSekarang.textContent = angka(sekarang, 1) + " kg";
        beratTarget.textContent = angka(target, 1) + " kg";

        const kelompok = kelompokkan(hari.catatan);
        daftarJenis.textContent = "";
        JENIS.forEach(function (j) {
            const grup = kelompok[j.kode];
            const baris = document.createElement("div");
            baris.className = "baris-jenis";
            baris.style.setProperty("--w", j.warna);

            const garis = document.createElement("span");
            garis.className = "bar-warna";

            const teks = document.createElement("div");
            teks.className = "teks";
            const nama = document.createElement("strong");
            nama.textContent = j.nama;
            const rinci = document.createElement("small");
            rinci.textContent = grup.nama.length
                ? Array.from(new Set(grup.nama)).join(", ")
                : "Belum ditambahkan";
            teks.append(nama, rinci);

            const kkal = document.createElement("div");
            kkal.className = "angka-kkal";
            kkal.textContent = grup.nama.length ? angka(grup.total) + " kkal" : "—";

            baris.append(garis, teks, kkal);
            daftarJenis.appendChild(baris);
        });

        window.dispatchEvent(new CustomEvent("tampilan-dirender"));
    }

    function renderMakanan() {
        const hari = state.hariIni;
        const program = state.program;
        if (!hari || !program) { return; }

        const batas = hari.batas || program.batas_kalori;
        const kelompok = kelompokkan(hari.catatan);

        kartuJenis.textContent = "";
        JENIS.forEach(function (j) {
            const grup = kelompok[j.kode];
            const kartu = document.createElement("div");
            kartu.className = "kartu kartu-jenis";
            const label = document.createElement("span");
            label.className = "label";
            label.textContent = j.nama;
            const angkaKkal = document.createElement("strong");
            angkaKkal.textContent = grup.nama.length ? angka(grup.total) + " kkal" : "—";
            const rinci = document.createElement("small");
            rinci.textContent = grup.nama.length
                ? Array.from(new Set(grup.nama)).join(", ")
                : "Belum ditambahkan";
            kartu.append(label, angkaKkal, rinci);
            kartuJenis.appendChild(kartu);
        });

        rangkumanAngka.textContent = angka(hari.total) + " / " + angka(batas) + " kkal";
        barMakanan.style.width = Math.min(100, Math.round((hari.total / batas) * 100)) + "%";
        barMakanan.classList.toggle("lewat", hari.total >= batas);

        daftarCatatan.textContent = "";
        if (hari.catatan.length === 0) {
            const kosong = document.createElement("li");
            kosong.className = "kosong";
            kosong.textContent = "Belum ada makanan tercatat hari ini.";
            daftarCatatan.appendChild(kosong);
        }

        hari.catatan.forEach(function (c) {
            const baris = document.createElement("li");
            const teks = document.createElement("span");
            teks.textContent =
                c.jam + " · " + c.nama + " (" + c.jumlah + " " + c.satuan + ") · " + c.kalori + " kkal";
            const hapus = document.createElement("button");
            hapus.type = "button";
            hapus.className = "tombol-kecil";
            hapus.textContent = "Hapus";
            hapus.addEventListener("click", function () { hapusCatatan(c.id); });
            baris.append(teks, hapus);
            daftarCatatan.appendChild(baris);
        });

        window.dispatchEvent(new CustomEvent("makanan-dirender"));
    }

    function renderProgres() {
        const profil = state.profil;
        const program = state.program;
        if (!profil || !program) { return; }

        const target = program.berat_awal - program.target_kg;
        progSekarang.textContent = angka(profil.berat_kg, 1) + " kg";
        progTurun.textContent = "Turun " + angka(Math.max(0, program.berat_awal - profil.berat_kg), 1) + " kg";
        progTarget.textContent = angka(target, 1) + " kg";
        progSisa.textContent = "Sisa " + angka(Math.max(0, profil.berat_kg - target), 1) + " kg";

        const mulai = new Date(program.mulai + "T00:00:00");
        const hariIni = new Date();
        hariIni.setHours(0, 0, 0, 0);
        let hariKe = Math.floor((hariIni - mulai) / 86400000) + 1;
        hariKe = Math.min(program.hari, Math.max(1, hariKe));

        progHariKe.textContent = "Hari ke-" + hariKe;
        progHariSub.textContent = "dari " + program.hari + " hari";
        progJudul.textContent = "Program " + program.nama_mode;
        progRingkas.textContent = "Turun " + program.target_kg + " kg dalam " + program.hari + " hari";
        progBatasAngka.textContent = angka(program.batas_kalori) + " kkal";
        progDefisit.textContent = angka(program.defisit) + " kkal";
        progMulai.textContent = mulai.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
        progHariBar.style.width = Math.round((hariKe / program.hari) * 100) + "%";
        progHariTeks.textContent = "Hari ke-" + hariKe + " dari " + program.hari + ". Pelan-pelan saja, yang penting konsisten.";
        window.dispatchEvent(new CustomEvent("tampilan-dirender"));
    }

    async function muatPaketProgres() {
        pesanProgram.textContent = "";
        try {
            const hasil = await api("/api/paket");
            if (!hasil.ok) {
                pesanProgram.textContent = hasil.data.error || "Gagal memuat pilihan program.";
                return;
            }
            infoTdeeProgres.textContent =
                "Perkiraan kebutuhan kalori harianmu: " + angka(hasil.data.tdee) +
                " kkal. BMI: " + hasil.data.bmi + ". Pilih paket di bawah untuk mengganti programmu.";
            catatanProgram.textContent = hasil.data.catatan;
            isiPaket(daftarPaketProgres, hasil.data, state.program, true);
        } catch (error) {
            pesanProgram.textContent = "Tidak bisa terhubung ke server.";
        }
    }

    function renderProfil() {
        const p = state.profil;
        if (!p) { return; }

        profilAvatar.textContent = inisial(p.nama);
        profilJudulNama.textContent = p.nama;
        profilUsername.textContent = "@" + state.username;
        profilPilProgram.textContent = state.program ? "Program " + state.program.nama_mode : "";
        dataUsia.textContent = p.usia + " tahun";
        dataJk.textContent = p.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan";
        dataBerat.textContent = angka(p.berat_kg, 1) + " kg";
        dataTinggi.textContent = angka(p.tinggi_cm, 1) + " cm";

        formEdit.hidden = true;
        ringkasanProfil.hidden = false;
        tombolEditProfil.hidden = false;
    }

    async function hapusCatatan(id) {
        const hasil = await api("/api/catatan/" + id, { method: "DELETE" });
        if (hasil.ok) {
            state.hariIni = hasil.data;
            renderBeranda();
            renderMakanan();
            tampilToast("Catatan dihapus");
        }
    }

    /* ---------- Pindai makanan (jendela di Beranda) ---------- */

    function hitungUlang(item) {
        item.kalori = item.perSatuan !== null ? Math.round(item.perSatuan * item.jumlah) : null;
        item.gram = item.gramPerSatuan !== null ? Math.round(item.gramPerSatuan * item.jumlah) : null;
    }

    function ubahJumlah(indeks, selisih) {
        const item = hasilPindai[indeks];
        const baru = Math.round((item.jumlah + selisih) * 2) / 2;
        item.jumlah = Math.min(50, Math.max(0.5, baru));
        hitungUlang(item);
        renderHasil();
    }

    function renderHasil() {
        const adaIsi = hasilPindai.length > 0;
        kartuHasil.hidden = !adaIsi;
        hasilMakanan.hidden = adaIsi;
        pesanSimpan.textContent = "";
        if (!adaIsi) { return; }

        daftarHasil.textContent = "";
        let total = 0;
        let adaValid = false;

        hasilPindai.forEach(function (item, indeks) {
            const baris = document.createElement("li");
            baris.className = "baris-hasil";

            const info = document.createElement("div");
            info.className = "hasil-info";
            const nama = document.createElement("strong");
            nama.textContent = item.nama;
            const rinci = document.createElement("small");
            rinci.textContent = item.kalori === null
                ? "Data porsi belum lengkap di database"
                : "±" + item.gram + " g · " + item.kalori + " kkal" +
                    (item.sumber ? " · sumber: " + item.sumber : "");
            info.append(nama, rinci);
            baris.appendChild(info);

            if (item.kalori !== null) {
                total += item.kalori;
                adaValid = true;

                const stepper = document.createElement("div");
                stepper.className = "stepper";
                const kurang = document.createElement("button");
                kurang.type = "button";
                kurang.setAttribute("aria-label", "Kurangi porsi");
                kurang.appendChild(buatIkon("minus"));
                kurang.addEventListener("click", function () { ubahJumlah(indeks, -0.5); });
                const nilai = document.createElement("span");
                nilai.textContent =
                    Number(item.jumlah).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " " + item.satuan;
                const tambah = document.createElement("button");
                tambah.type = "button";
                tambah.setAttribute("aria-label", "Tambah porsi");
                tambah.appendChild(buatIkon("plus"));
                tambah.addEventListener("click", function () { ubahJumlah(indeks, 0.5); });
                stepper.append(kurang, nilai, tambah);
                baris.appendChild(stepper);
            } else {
                baris.appendChild(document.createElement("span"));
            }

            const buang = document.createElement("button");
            buang.type = "button";
            buang.className = "tombol-ikon";
            buang.setAttribute("aria-label", "Hapus item");
            buang.appendChild(buatIkon("x"));
            buang.addEventListener("click", function () {
                hasilPindai.splice(indeks, 1);
                renderHasil();
            });
            baris.appendChild(buang);

            daftarHasil.appendChild(baris);
        });

        totalHasil.textContent = angka(total);
        tombolTambah.disabled = !adaValid;
    }

    async function muatDaftarMakanan() {
        if (daftarMakanan.length > 0) { return; }
        try {
            const hasil = await api("/api/makanan");
            if (hasil.ok) {
                daftarMakanan = hasil.data.makanan || [];
                isiPilihanManual();
            }
        } catch (error) {
            return;
        }
    }

    function isiPilihanManual() {
        pilihManual.textContent = "";
        const awal = document.createElement("option");
        awal.value = "";
        awal.textContent = daftarMakanan.length ? "Pilih makanan…" : "Daftar makanan kosong";
        pilihManual.appendChild(awal);

        daftarMakanan.forEach(function (m) {
            const opsi = document.createElement("option");
            opsi.value = m.nama;
            opsi.textContent = m.nama + " (" + m.kalori + " kkal per " + m.satuan + ")";
            pilihManual.appendChild(opsi);
        });
    }

    function tambahManual() {
        const nama = pilihManual.value;
        if (!nama) { return; }

        const m = daftarMakanan.find(function (x) { return x.nama === nama; });
        if (!m) { return; }

        const ada = hasilPindai.find(function (i) { return i.nama === nama; });
        if (ada) {
            ada.jumlah = Math.min(50, ada.jumlah + 1);
            hitungUlang(ada);
        } else {
            hasilPindai.push({
                nama: m.nama,
                jumlah: 1,
                satuan: m.satuan,
                gram: m.gram,
                kalori: m.kalori,
                perSatuan: m.kalori,
                gramPerSatuan: m.gram,
                sumber: m.sumber
            });
        }
        pilihManual.value = "";
        renderHasil();
    }

    function resetPindai() {
        hasilPindai = [];
        renderHasil();
        areaHasil.hidden = true;
        $("input-foto").value = "";
        $("status-server").textContent = "";
        $("info-hemat").textContent = "";
        hasilMakanan.textContent = "";
        pilihManual.value = "";
    }

    function bukaPindai() {
        resetPindai();
        pilihJenis.value = jenisDariJam(jamSekarang());
        muatDaftarMakanan();
        bukaModal("modal-pindai");
    }

    function tutupPindai() {
        if (typeof tutupKamera === "function") { tutupKamera(); }
        resetPindai();
        tutupModal("modal-pindai");
    }

    async function tambahkanKeCatatan() {
        const valid = hasilPindai.filter(function (i) { return i.kalori !== null; });
        if (valid.length === 0) { return; }

        const sebelum = state.hariIni ? state.hariIni.total : 0;
        const batas = state.hariIni ? state.hariIni.batas : null;

        pesanSimpan.textContent = "";
        tombolTambah.disabled = true;

        try {
            const hasil = await api("/api/catatan", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    makanan: valid.map(function (i) { return { nama: i.nama, jumlah: i.jumlah }; }),
                    jenis: pilihJenis.value
                })
            });

            if (!hasil.ok) {
                pesanSimpan.textContent = hasil.data.error || "Gagal menyimpan.";
                tombolTambah.disabled = false;
                return;
            }

            state.hariIni = hasil.data;
            tutupPindai();
            renderBeranda();
            renderMakanan();

            if (batas && sebelum < batas && hasil.data.total >= batas) {
                bunyiPeringatan();
            }
            tampilToast("Tersimpan ke catatan hari ini");
        } catch (error) {
            pesanSimpan.textContent = "Tidak bisa terhubung ke server.";
            tombolTambah.disabled = false;
        }
    }

    window.addEventListener("hasil-analisis", function (event) {
        const daftar = (event.detail && event.detail.makanan) || [];
        hasilPindai = daftar.map(function (i) {
            const ada = i.kalori !== null && i.jumlah > 0;
            return {
                nama: i.nama,
                jumlah: i.jumlah,
                satuan: i.satuan,
                gram: i.gram,
                kalori: i.kalori,
                perSatuan: ada ? i.kalori / i.jumlah : null,
                gramPerSatuan: ada && i.gram !== null ? i.gram / i.jumlah : null,
                sumber: i.sumber || ""
            };
        });
        renderHasil();
    });

    /* ---------- Tombol dan peristiwa ---------- */

    async function keluar() {
        try {
            await fetch("/api/keluar", { method: "POST" });
        } catch (error) {
            return;
        }
        state.username = "";
        state.profil = null;
        state.program = null;
        state.hariIni = null;
        hasilPindai = [];
        daftarMakanan = [];
        window.location.hash = "";
        tampilkanLayar("auth");
    }

    formProfil.addEventListener("submit", async function (event) {
        event.preventDefault();
        pesanProfil.textContent = "";

        try {
            const hasil = await api("/api/profil", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    nama: kolomNama.value.trim(),
                    usia: Number(kolomUsia.value),
                    jenis_kelamin: kolomJk.value,
                    berat_kg: Number(kolomBerat.value),
                    tinggi_cm: Number(kolomTinggi.value)
                })
            });
            if (!hasil.ok) {
                pesanProfil.textContent = hasil.data.error || "Gagal menyimpan data diri.";
                return;
            }
            await muatData();
        } catch (error) {
            pesanProfil.textContent = "Tidak bisa terhubung ke server.";
        }
    });

    tombolEditProfil.addEventListener("click", function () {
        const p = state.profil;
        if (!p) { return; }
        editNama.value = p.nama;
        editUsia.value = p.usia;
        editJk.value = p.jenis_kelamin;
        editBerat.value = p.berat_kg;
        editTinggi.value = p.tinggi_cm;
        pesanEdit.textContent = "";
        ringkasanProfil.hidden = true;
        tombolEditProfil.hidden = true;
        formEdit.hidden = false;
    });

    $("tombol-batal-edit").addEventListener("click", renderProfil);

    formEdit.addEventListener("submit", async function (event) {
        event.preventDefault();
        pesanEdit.textContent = "";

        try {
            const hasil = await api("/api/profil", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    nama: editNama.value.trim(),
                    usia: Number(editUsia.value),
                    jenis_kelamin: editJk.value,
                    berat_kg: Number(editBerat.value),
                    tinggi_cm: Number(editTinggi.value)
                })
            });
            if (!hasil.ok) {
                pesanEdit.textContent = hasil.data.error || "Gagal menyimpan data diri.";
                return;
            }
            tampilToast("Data diri diperbarui. Pilih ulang programmu agar kalorinya sesuai.");
            await muatData();
        } catch (error) {
            pesanEdit.textContent = "Tidak bisa terhubung ke server.";
        }
    });

    $("tombol-kembali-profil").addEventListener("click", function () {
        tampilkanOnboardingProfil(state.profil);
    });

    avatar.addEventListener("click", bukaDrawerProfil);
    $("tutup-profil").addEventListener("click", tutupDrawerProfil);
    $("latar-profil").addEventListener("click", tutupDrawerProfil);

    tombolPindai.addEventListener("click", bukaPindai);
    $("tutup-pindai").addEventListener("click", tutupPindai);
    $("latar-pindai").addEventListener("click", tutupPindai);
    $("tombol-manual").addEventListener("click", tambahManual);
    tombolTambah.addEventListener("click", tambahkanKeCatatan);

    $("konfirmasi-ok").addEventListener("click", function () { selesaikanKonfirmasi(true); });
    $("konfirmasi-batal").addEventListener("click", function () { selesaikanKonfirmasi(false); });
    $("latar-konfirmasi").addEventListener("click", function () { selesaikanKonfirmasi(false); });

    document.addEventListener("keydown", function (event) {
        if (event.key !== "Escape") { return; }
        if (!$("modal-konfirmasi").hidden) {
            selesaikanKonfirmasi(false);
        } else if (!$("modal-pindai").hidden) {
            tutupPindai();
        } else if (!drawerProfil.hidden) {
            tutupDrawerProfil();
        }
    });

    $("tombol-keluar").addEventListener("click", keluar);
    $("tombol-keluar-2").addEventListener("click", keluar);

    window.addEventListener("berat-berubah", function (event) {
        if (state.profil && event.detail && event.detail.sekarang !== null) {
            state.profil.berat_kg = event.detail.sekarang;
        }
    });

    window.addEventListener("catatan-berubah", function () {
        muatHariIni();
    });

    window.addEventListener("akun-masuk", mulai);
    window.addEventListener("hashchange", function () {
        if (!aplikasi.hidden) { arahkan(); }
    });

    tipsTeks.textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
    mulai();
})();