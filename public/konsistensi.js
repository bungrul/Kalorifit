(function () {
    const $ = function (id) { return document.getElementById(id); };

    const aplikasi = $("aplikasi");
    const halamanProgres = document.querySelector('[data-halaman="progres"]');
    const toast = $("toast");

    const IKON_LENCANA = {
        langkah_pertama: "daun",
        pemula_diet: "garpu",
        konsisten: "kalender",
        kebiasaan_sehat: "percik",
        penjelajah_makanan: "scan",
        rajin_menimbang: "grafik",
        setengah_jalan: "panah",
        target_tercapai: "percik"
    };

    let dataKonsistensi = null;
    let minggu = "0";
    let sedangMuatK = false;
    let perluUlangK = false;
    let sedangMuatR = false;
    let perluUlangR = false;
    let timerToast = null;

    function angka(n, desimal) {
        const d = desimal || 0;
        return Number(n).toLocaleString("id-ID", {
            minimumFractionDigits: d,
            maximumFractionDigits: d
        });
    }

    function tampilToast(teks) {
        toast.textContent = teks;
        toast.classList.add("tampil");
        clearTimeout(timerToast);
        timerToast = setTimeout(function () {
            toast.classList.remove("tampil");
        }, 3600);
    }

    function buatIkon(nama) {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("class", "ikon");
        const pakai = document.createElementNS("http://www.w3.org/2000/svg", "use");
        pakai.setAttribute("href", "#i-" + nama);
        svg.appendChild(pakai);
        return svg;
    }

    function formatTanggal(iso) {
        return new Date(iso + "T00:00:00").toLocaleDateString("id-ID", {
            day: "numeric",
            month: "short"
        });
    }

    /* ---------- Streak dan lencana ---------- */

    function renderStreak() {
        const d = dataKonsistensi;
        if (!d) { return; }

        $("streak-judul").textContent = d.streak_sekarang > 0
            ? d.streak_sekarang + " hari beruntun"
            : "Mulai streak-mu hari ini";

        const wadah = $("streak-hari");
        wadah.textContent = "";
        d.minggu_ini.forEach(function (h) {
            const item = document.createElement("div");
            item.className = "streak-item";
            const label = document.createElement("span");
            label.textContent = h.label;
            const bulat = document.createElement("div");
            bulat.className = "streak-bulat" +
                (h.aktif ? " aktif" : "") +
                (h.hari_ini ? " hari-ini" : "") +
                (h.depan ? " depan" : "");
            bulat.textContent = h.aktif ? "✓" : "";
            item.append(label, bulat);
            wadah.appendChild(item);
        });
    }

    function lencanaTerlihat() {
        try {
            const mentah = window.localStorage.getItem("dietmate_lencana");
            return mentah === null ? null : JSON.parse(mentah);
        } catch (error) {
            return null;
        }
    }

    function simpanLencana(daftar) {
        try {
            window.localStorage.setItem("dietmate_lencana", JSON.stringify(daftar));
        } catch (error) {
            return;
        }
    }

    function renderLencana(baruKode) {
        const d = dataKonsistensi;
        if (!d) { return; }

        $("ln-streak").textContent = d.streak_sekarang + " hari";
        $("ln-terpanjang").textContent = d.streak_terpanjang + " hari";
        $("ln-total").textContent = d.total_hari_aktif + " hari";

        const grid = $("grid-lencana");
        grid.textContent = "";
        d.lencana.forEach(function (l) {
            const kartu = document.createElement("div");
            kartu.className = "lencana" + (l.terbuka ? "" : " terkunci") +
                (baruKode.indexOf(l.kode) !== -1 ? " baru" : "");

            const ikon = document.createElement("div");
            ikon.className = "lencana-ikon";
            ikon.appendChild(buatIkon(IKON_LENCANA[l.kode] || "percik"));

            const nama = document.createElement("strong");
            nama.textContent = l.nama;
            const deskripsi = document.createElement("small");
            deskripsi.textContent = l.deskripsi;

            const bar = document.createElement("div");
            bar.className = "bar";
            const isi = document.createElement("div");
            isi.className = "bar-isi";
            isi.style.width = Math.round((l.nilai / l.target) * 100) + "%";
            bar.appendChild(isi);

            const progres = document.createElement("small");
            progres.textContent = l.terbuka ? "Terbuka" : l.nilai + " / " + l.target;

            kartu.append(ikon, nama, deskripsi, bar, progres);
            grid.appendChild(kartu);
        });
    }

    function periksaLencanaBaru() {
        const d = dataKonsistensi;
        const terbukaSekarang = d.lencana.filter(function (l) { return l.terbuka; })
            .map(function (l) { return l.kode; });
        const sebelumnya = lencanaTerlihat();

        let baru = [];
        if (sebelumnya !== null) {
            baru = terbukaSekarang.filter(function (k) { return sebelumnya.indexOf(k) === -1; });
        }
        simpanLencana(terbukaSekarang);

        if (baru.length > 0) {
            const nama = d.lencana.find(function (l) { return l.kode === baru[0]; }).nama;
            tampilToast("Lencana baru terbuka: " + nama + "!");
        }
        return baru;
    }

    async function muatKonsistensi() {
        if (aplikasi.hidden) { return; }
        if (sedangMuatK) {
            perluUlangK = true;
            return;
        }

        sedangMuatK = true;
        try {
            const respons = await fetch("/api/konsistensi");
            if (respons.ok) {
                dataKonsistensi = await respons.json();
                const baru = periksaLencanaBaru();
                renderStreak();
                renderLencana(baru);
            }
        } catch (error) {
            return;
        } finally {
            sedangMuatK = false;
            if (perluUlangK) {
                perluUlangK = false;
                muatKonsistensi();
            }
        }
    }

    /* ---------- Rekap mingguan ---------- */

    function gambarBatang(d) {
        const wadah = $("rekap-grafik");
        wadah.textContent = "";

        const NS = "http://www.w3.org/2000/svg";
        const lebar = 600;
        const tinggi = 230;
        const kiri = 16;
        const kanan = 16;
        const atas = 22;
        const bawah = 30;
        const lebarDalam = lebar - kiri - kanan;
        const tinggiDalam = tinggi - atas - bawah;

        const total = d.hari.map(function (h) { return h.total; });
        const nilaiMaks = Math.max(
            Math.max.apply(null, total),
            d.batas ? d.batas * 1.15 : 0,
            1
        );

        function buat(nama, atribut) {
            const el = document.createElementNS(NS, nama);
            Object.keys(atribut).forEach(function (k) { el.setAttribute(k, atribut[k]); });
            return el;
        }

        const svg = buat("svg", {
            viewBox: "0 0 " + lebar + " " + tinggi,
            "class": "grafik-svg",
            role: "img",
            "aria-label": "Grafik kalori harian satu minggu"
        });

        const lebarSlot = lebarDalam / 7;
        const lebarBatang = Math.min(40, lebarSlot * 0.55);
        const dasar = atas + tinggiDalam;

        if (d.batas) {
            const yBatas = atas + (1 - d.batas / nilaiMaks) * tinggiDalam;
            svg.appendChild(buat("line", {
                x1: kiri, x2: lebar - kanan, y1: yBatas, y2: yBatas,
                stroke: "#d9776b", "stroke-width": "1.5", "stroke-dasharray": "5 4"
            }));
            const labelBatas = buat("text", {
                x: lebar - kanan, y: yBatas - 5, "text-anchor": "end", "class": "grafik-teks"
            });
            labelBatas.textContent = "Batas " + angka(d.batas) + " kkal";
            svg.appendChild(labelBatas);
        }

        d.hari.forEach(function (h, i) {
            const x = kiri + i * lebarSlot + (lebarSlot - lebarBatang) / 2;
            const tinggiBatang = h.total > 0 ? Math.max(4, (h.total / nilaiMaks) * tinggiDalam) : 3;
            const y = dasar - tinggiBatang;

            let warna = "#65b88a";
            if (h.total === 0) { warna = "#e4e8e5"; }
            else if (d.batas && h.total > d.batas) { warna = "#e8a13a"; }

            const batang = buat("rect", {
                x: x, y: y, width: lebarBatang, height: tinggiBatang, rx: 6,
                fill: warna, opacity: h.depan ? 0.4 : 1
            });
            const judul = document.createElementNS(NS, "title");
            judul.textContent = h.label + " · " + angka(h.total) + " kkal · " + h.jumlah + " makanan";
            batang.appendChild(judul);
            svg.appendChild(batang);

            if (h.total > 0) {
                const nilai = buat("text", {
                    x: x + lebarBatang / 2, y: y - 5, "text-anchor": "middle", "class": "grafik-teks"
                });
                nilai.textContent = angka(h.total);
                svg.appendChild(nilai);
            }

            const label = buat("text", {
                x: x + lebarBatang / 2, y: tinggi - 8, "text-anchor": "middle", "class": "grafik-teks"
            });
            label.textContent = h.label;
            svg.appendChild(label);
        });

        wadah.appendChild(svg);
    }

    function renderRekap(d) {
        $("rekap-judul").textContent = d.minggu === 0 ? "Rekap minggu ini" : "Rekap minggu lalu";
        $("rekap-rentang").textContent =
            formatTanggal(d.senin) + " sampai " + formatTanggal(d.akhir_minggu);

        const r = d.ringkasan;
        $("rekap-aktif").textContent = r.hari_aktif + " dari " + r.hari_berjalan;
        $("rekap-rata").textContent = r.hari_aktif > 0 ? angka(r.rata_kalori) + " kkal" : "—";

        if (r.perubahan_berat === null) {
            $("rekap-berat").textContent = "—";
        } else {
            const tanda = r.perubahan_berat > 0 ? "+" : r.perubahan_berat < 0 ? "−" : "";
            $("rekap-berat").textContent =
                tanda + angka(Math.abs(r.perubahan_berat), 1) + " kg";
        }

        gambarBatang(d);

        const umpan = $("rekap-umpan");
        umpan.textContent = "";
        d.umpan_balik.forEach(function (teks) {
            const p = document.createElement("p");
            p.textContent = teks;
            umpan.appendChild(p);
        });
        d.peringatan.forEach(function (teks) {
            const p = document.createElement("p");
            p.className = "peringatan-teks";
            p.textContent = teks;
            umpan.appendChild(p);
        });
    }

    async function muatRekap() {
        if (aplikasi.hidden || halamanProgres.hidden) { return; }
        if (sedangMuatR) {
            perluUlangR = true;
            return;
        }

        sedangMuatR = true;
        try {
            const respons = await fetch("/api/rekap?minggu=" + encodeURIComponent(minggu));
            if (respons.ok) {
                renderRekap(await respons.json());
            }
        } catch (error) {
            return;
        } finally {
            sedangMuatR = false;
            if (perluUlangR) {
                perluUlangR = false;
                muatRekap();
            }
        }
    }

    $("filter-rekap").addEventListener("click", function (event) {
        const tombol = event.target.closest("[data-minggu]");
        if (!tombol) { return; }

        minggu = tombol.dataset.minggu;
        $("filter-rekap").querySelectorAll(".chip").forEach(function (c) {
            c.classList.toggle("aktif", c === tombol);
        });
        muatRekap();
    });

    window.addEventListener("tampilan-dirender", function () {
        muatKonsistensi();
        muatRekap();
    });
})();