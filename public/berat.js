(function () {
    const $ = function (id) { return document.getElementById(id); };

    const aplikasi = $("aplikasi");
    const toast = $("toast");
    const grafikBerat = $("grafik-berat");
    const daftarBerat = $("daftar-berat");
    const peringatanBerat = $("peringatan-berat");
    const modalBerat = $("modal-berat");
    const formBerat = $("form-berat");
    const beratTanggal = $("berat-tanggal");
    const beratNilai = $("berat-nilai");
    const pesanBerat = $("pesan-berat");
    const filterRentang = $("filter-rentang");

    let rentang = "30";
    let data = null;
    let sedangMuat = false;
    let perluUlang = false;
    let timerToast = null;

    function angka(n, desimal) {
        const d = desimal || 0;
        return Number(n).toLocaleString("id-ID", {
            minimumFractionDigits: d,
            maximumFractionDigits: d
        });
    }

    function setTeks(id, teks) {
        const el = $(id);
        if (el) { el.textContent = teks; }
    }

    function tampilToast(teks) {
        toast.textContent = teks;
        toast.classList.add("tampil");
        clearTimeout(timerToast);
        timerToast = setTimeout(function () {
            toast.classList.remove("tampil");
        }, 3200);
    }

    function tanggalLokal() {
        const d = new Date();
        return d.getFullYear() + "-" +
            String(d.getMonth() + 1).padStart(2, "0") + "-" +
            String(d.getDate()).padStart(2, "0");
    }

    function formatTanggal(iso) {
        return new Date(iso + "T00:00:00").toLocaleDateString("id-ID", {
            day: "numeric",
            month: "short"
        });
    }

    function renderKartu() {
        if (!data || data.awal === null) {
            setTeks("gb-awal", "—");
            setTeks("gb-sekarang", "—");
            setTeks("gb-target", "—");
            setTeks("gb-progres-teks", "");
            $("gb-progres-bar").style.width = "0%";
            return;
        }

        const sisa = Math.max(0, data.sekarang - data.target);
        setTeks("gb-awal", angka(data.awal, 1) + " kg");
        setTeks("gb-sekarang", angka(data.sekarang, 1) + " kg");
        setTeks("gb-target", angka(data.target, 1) + " kg");
        $("gb-progres-bar").style.width = data.progres + "%";
        setTeks(
            "gb-progres-teks",
            data.sekarang > data.awal
                ? "Berat badan bisa naik turun. Tetap pelan-pelan dan konsisten."
                : data.progres + "% menuju target · sisa " + angka(sisa, 1) + " kg"
        );
    }

    function perbaruiKartuLain() {
        if (!data || data.awal === null) { return; }

        const turun = data.awal - data.sekarang;
        const sisa = Math.max(0, data.sekarang - data.target);

        setTeks("berat-awal", angka(data.awal, 1) + " kg");
        setTeks("berat-sekarang", angka(data.sekarang, 1) + " kg");
        setTeks("berat-target", angka(data.target, 1) + " kg");

        let judul = "Awal perjalananmu";
        let ringkas = "Belum ada perubahan";
        if (turun > 0.049) {
            judul = "Turun " + angka(turun, 1) + " kg · " + data.progres + "% menuju target";
            ringkas = "Turun " + angka(turun, 1) + " kg";
        } else if (turun < -0.049) {
            judul = "Naik " + angka(-turun, 1) + " kg dari awal";
            ringkas = "Naik " + angka(-turun, 1) + " kg dari awal";
        }
        setTeks("berat-judul", judul);

        setTeks("prog-sekarang", angka(data.sekarang, 1) + " kg");
        setTeks("prog-turun", ringkas);
        setTeks("prog-target", angka(data.target, 1) + " kg");
        setTeks("prog-sisa", "Sisa " + angka(sisa, 1) + " kg");
    }

    function renderDaftar() {
        daftarBerat.textContent = "";
        const catatan = data && data.catatan
            ? data.catatan.slice().reverse().slice(0, 8)
            : [];

        if (catatan.length === 0) {
            const kosong = document.createElement("li");
            kosong.className = "kosong";
            kosong.textContent = "Belum ada catatan berat badan.";
            daftarBerat.appendChild(kosong);
            return;
        }

        catatan.forEach(function (c) {
            const baris = document.createElement("li");
            const teks = document.createElement("span");
            teks.textContent = formatTanggal(c.tanggal) + " · " + angka(c.berat_kg, 1) + " kg";
            const hapusTombol = document.createElement("button");
            hapusTombol.type = "button";
            hapusTombol.className = "tombol-kecil";
            hapusTombol.textContent = "Hapus";
            hapusTombol.addEventListener("click", function () { hapus(c.id); });
            baris.append(teks, hapusTombol);
            daftarBerat.appendChild(baris);
        });
    }

    function gambarGrafik(catatan) {
        grafikBerat.textContent = "";

        if (!catatan || catatan.length === 0) {
            const kosong = document.createElement("p");
            kosong.className = "kosong-grafik";
            kosong.textContent =
                "Belum ada catatan berat di rentang ini. Mulai dengan menekan Catat berat badan.";
            grafikBerat.appendChild(kosong);
            return;
        }

        const NS = "http://www.w3.org/2000/svg";
        const lebar = 600;
        const tinggi = 230;
        const kiri = 48;
        const kanan = 20;
        const atas = 16;
        const bawah = 32;
        const lebarDalam = lebar - kiri - kanan;
        const tinggiDalam = tinggi - atas - bawah;

        const waktu = catatan.map(function (c) {
            return new Date(c.tanggal + "T00:00:00").getTime();
        });
        const nilai = catatan.map(function (c) { return c.berat_kg; });
        const nilaiMin = Math.min.apply(null, nilai);
        const nilaiMax = Math.max.apply(null, nilai);
        const jangkauan = Math.max(nilaiMax - nilaiMin, 1);
        const batasBawah = nilaiMin - jangkauan * 0.2;
        const batasAtas = nilaiMax + jangkauan * 0.2;
        const t0 = waktu[0];
        const t1 = waktu[waktu.length - 1];

        function posX(t) {
            return t1 === t0
                ? kiri + lebarDalam / 2
                : kiri + ((t - t0) / (t1 - t0)) * lebarDalam;
        }

        function posY(v) {
            return atas + ((batasAtas - v) / (batasAtas - batasBawah)) * tinggiDalam;
        }

        function buat(nama, atribut) {
            const el = document.createElementNS(NS, nama);
            Object.keys(atribut).forEach(function (k) {
                el.setAttribute(k, atribut[k]);
            });
            return el;
        }

        const svg = buat("svg", {
            viewBox: "0 0 " + lebar + " " + tinggi,
            "class": "grafik-svg",
            role: "img",
            "aria-label": "Grafik perkembangan berat badan"
        });

        const defs = buat("defs", {});
        const gradien = buat("linearGradient", { id: "gradBerat", x1: "0", y1: "0", x2: "0", y2: "1" });
        gradien.appendChild(buat("stop", { offset: "0%", "stop-color": "#65b88a", "stop-opacity": "0.35" }));
        gradien.appendChild(buat("stop", { offset: "100%", "stop-color": "#65b88a", "stop-opacity": "0" }));
        defs.appendChild(gradien);
        svg.appendChild(defs);

        for (let i = 0; i < 4; i++) {
            const nilaiGaris = batasAtas - (i * (batasAtas - batasBawah)) / 3;
            const y = posY(nilaiGaris);
            svg.appendChild(buat("line", {
                x1: kiri, x2: lebar - kanan, y1: y, y2: y,
                stroke: "#e6ebe7", "stroke-width": "1", "stroke-dasharray": "4 4"
            }));
            const label = buat("text", { x: kiri - 8, y: y + 4, "text-anchor": "end", "class": "grafik-teks" });
            label.textContent = angka(nilaiGaris, 1);
            svg.appendChild(label);
        }

        const titik = catatan.map(function (c, i) {
            return { x: posX(waktu[i]), y: posY(nilai[i]), c: c };
        });

        if (titik.length > 1) {
            const garis = titik.map(function (p, i) {
                return (i === 0 ? "M" : "L") + p.x.toFixed(1) + " " + p.y.toFixed(1);
            }).join(" ");
            const dasar = (atas + tinggiDalam).toFixed(1);
            const area = garis +
                " L" + titik[titik.length - 1].x.toFixed(1) + " " + dasar +
                " L" + titik[0].x.toFixed(1) + " " + dasar + " Z";

            svg.appendChild(buat("path", { d: area, fill: "url(#gradBerat)" }));
            svg.appendChild(buat("path", {
                d: garis, fill: "none", stroke: "#65b88a", "stroke-width": "3",
                "stroke-linecap": "round", "stroke-linejoin": "round"
            }));
        }

        titik.forEach(function (p, i) {
            const terakhir = i === titik.length - 1;
            const lingkaran = buat("circle", {
                cx: p.x, cy: p.y, r: terakhir ? 6 : 4, fill: "#ffffff",
                stroke: terakhir ? "#245c43" : "#65b88a",
                "stroke-width": terakhir ? 3 : 2
            });
            const judulTitik = document.createElementNS(NS, "title");
            judulTitik.textContent = formatTanggal(p.c.tanggal) + " · " + angka(p.c.berat_kg, 1) + " kg";
            lingkaran.appendChild(judulTitik);
            svg.appendChild(lingkaran);
        });

        const labelAwal = buat("text", {
            x: titik.length > 1 ? kiri : titik[0].x,
            y: tinggi - 8,
            "text-anchor": titik.length > 1 ? "start" : "middle",
            "class": "grafik-teks"
        });
        labelAwal.textContent = formatTanggal(catatan[0].tanggal);
        svg.appendChild(labelAwal);

        if (titik.length > 1) {
            const labelAkhir = buat("text", {
                x: lebar - kanan, y: tinggi - 8, "text-anchor": "end", "class": "grafik-teks"
            });
            labelAkhir.textContent = formatTanggal(catatan[catatan.length - 1].tanggal);
            svg.appendChild(labelAkhir);
        }

        grafikBerat.appendChild(svg);
    }

    async function muat() {
        if (aplikasi.hidden) { return; }
        if (sedangMuat) {
            perluUlang = true;
            return;
        }

        sedangMuat = true;
        try {
            const respons = await fetch("/api/berat?rentang=" + encodeURIComponent(rentang));
            if (respons.ok) {
                data = await respons.json();
                renderKartu();
                gambarGrafik(data.catatan);
                renderDaftar();
                perbaruiKartuLain();
                window.dispatchEvent(new CustomEvent("berat-berubah", {
                    detail: { sekarang: data.sekarang }
                }));
            }
        } catch (error) {
            return;
        } finally {
            sedangMuat = false;
            if (perluUlang) {
                perluUlang = false;
                muat();
            }
        }
    }

    async function hapus(id) {
        try {
            const respons = await fetch("/api/berat/" + id, { method: "DELETE" });
            if (respons.ok) {
                peringatanBerat.hidden = true;
                tampilToast("Catatan berat dihapus");
                muat();
            }
        } catch (error) {
            return;
        }
    }

    function bukaModalBerat() {
        beratTanggal.value = tanggalLokal();
        beratTanggal.max = tanggalLokal();
        beratNilai.value = "";
        pesanBerat.textContent = "";
        modalBerat.hidden = false;
        document.body.classList.add("modal-terbuka");
        beratNilai.focus();
    }

    function tutupModalBerat() {
        modalBerat.hidden = true;
        if (document.querySelectorAll(".modal:not([hidden])").length === 0) {
            document.body.classList.remove("modal-terbuka");
        }
    }

    formBerat.addEventListener("submit", async function (event) {
        event.preventDefault();
        pesanBerat.textContent = "";

        try {
            const respons = await fetch("/api/berat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tanggal: beratTanggal.value,
                    berat_kg: Number(beratNilai.value)
                })
            });
            const hasil = await respons.json().catch(function () { return {}; });

            if (!respons.ok) {
                pesanBerat.textContent = hasil.error || "Gagal menyimpan.";
                return;
            }

            tutupModalBerat();
            tampilToast("Berat badan tersimpan");

            if (hasil.peringatan) {
                peringatanBerat.textContent = hasil.peringatan;
                peringatanBerat.hidden = false;
            } else {
                peringatanBerat.hidden = true;
            }
            muat();
        } catch (error) {
            pesanBerat.textContent = "Tidak bisa terhubung ke server.";
        }
    });

    filterRentang.addEventListener("click", function (event) {
        const tombol = event.target.closest("[data-rentang]");
        if (!tombol) { return; }

        rentang = tombol.dataset.rentang;
        filterRentang.querySelectorAll(".chip").forEach(function (c) {
            c.classList.toggle("aktif", c === tombol);
        });
        muat();
    });

    $("tombol-catat-berat").addEventListener("click", bukaModalBerat);
    $("tutup-berat").addEventListener("click", tutupModalBerat);
    $("batal-berat").addEventListener("click", tutupModalBerat);
    $("latar-berat").addEventListener("click", tutupModalBerat);

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && !modalBerat.hidden) {
            tutupModalBerat();
        }
    });

    window.addEventListener("tampilan-dirender", muat);
})();