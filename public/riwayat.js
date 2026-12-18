(function () {
    const $ = function (id) { return document.getElementById(id); };

    const NAMA_JENIS = {
        sarapan: "Sarapan",
        makan_siang: "Makan Siang",
        makan_malam: "Makan Malam",
        camilan: "Camilan"
    };

    const halamanRiwayat = document.querySelector('[data-halaman="progres"]');
    const filterRiwayat = $("filter-riwayat");
    const filterJenisRiwayat = $("filter-jenis-riwayat");
    const cariRiwayat = $("cari-riwayat");
    const daftarRiwayat = $("daftar-riwayat");
    const infoFilter = $("info-filter-riwayat");

    let rentang = "7";
    let filterJenis = "semua";
    let data = null;
    let sedangMuat = false;
    let perluUlang = false;

    function angka(n) {
        return Number(n).toLocaleString("id-ID", { maximumFractionDigits: 0 });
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

    function kodeJenis(c) {
        return c.jenis && NAMA_JENIS[c.jenis] ? c.jenis : jenisDariJam(c.jam);
    }

    function formatHari(iso) {
        return new Date(iso + "T00:00:00").toLocaleDateString("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "short"
        });
    }

    function render() {
        daftarRiwayat.textContent = "";
        infoFilter.textContent = "";
        if (!data) { return; }

        $("rw-total-makanan").textContent = data.ringkasan.total_makanan;
        $("rw-hari-aktif").textContent = data.ringkasan.hari_aktif + " dari " + data.jumlah_hari;
        $("rw-rata").textContent = angka(data.ringkasan.rata_kalori) + " kkal";

        const kata = cariRiwayat.value.trim().toLowerCase();
        let tampil = 0;

        data.hari.forEach(function (h) {
            const item = h.catatan.filter(function (c) {
                const cocokJenis = filterJenis === "semua" || kodeJenis(c) === filterJenis;
                const cocokNama = !kata || c.nama.toLowerCase().indexOf(kata) !== -1;
                return cocokJenis && cocokNama;
            });
            if (item.length === 0) { return; }
            tampil += item.length;

            const blok = document.createElement("div");
            blok.className = "hari-riwayat";

            const kepala = document.createElement("div");
            kepala.className = "hari-kepala";
            const tanggal = document.createElement("strong");
            tanggal.textContent = formatHari(h.tanggal);
            const total = document.createElement("span");
            total.textContent = data.batas
                ? angka(h.total) + " / " + angka(data.batas) + " kkal"
                : angka(h.total) + " kkal";
            kepala.append(tanggal, total);
            blok.appendChild(kepala);

            if (data.batas) {
                const bar = document.createElement("div");
                bar.className = "bar";
                const isi = document.createElement("div");
                isi.className = "bar-isi" + (h.total >= data.batas ? " lewat" : "");
                isi.style.width = Math.min(100, Math.round((h.total / data.batas) * 100)) + "%";
                bar.appendChild(isi);
                blok.appendChild(bar);
            }

            const daftar = document.createElement("ul");
            daftar.className = "daftar-catatan";
            item.forEach(function (c) {
                const baris = document.createElement("li");

                const teks = document.createElement("span");
                const label = document.createElement("span");
                label.className = "label-jenis";
                label.textContent = NAMA_JENIS[kodeJenis(c)];
                teks.appendChild(label);
                teks.appendChild(document.createTextNode(
                    c.jam + " · " + c.nama + " (" + c.jumlah + " " + c.satuan + ") · " + c.kalori + " kkal"
                ));

                const hapusTombol = document.createElement("button");
                hapusTombol.type = "button";
                hapusTombol.className = "tombol-kecil";
                hapusTombol.textContent = "Hapus";
                hapusTombol.addEventListener("click", function () { hapus(c.id); });

                baris.append(teks, hapusTombol);
                daftar.appendChild(baris);
            });
            blok.appendChild(daftar);
            daftarRiwayat.appendChild(blok);
        });

        if (tampil === 0) {
            const kosong = document.createElement("p");
            kosong.className = "kosong-grafik";
            kosong.textContent = data.ringkasan.total_makanan === 0
                ? "Belum ada makanan tercatat di rentang ini."
                : "Tidak ada catatan yang cocok dengan filter.";
            daftarRiwayat.appendChild(kosong);
        }

        if (data.ringkasan.total_makanan > 0) {
            infoFilter.textContent =
                "Menampilkan " + tampil + " dari " + data.ringkasan.total_makanan + " catatan.";
        }
    }

    async function muat() {
        if (halamanRiwayat.hidden) { return; }
        if (sedangMuat) {
            perluUlang = true;
            return;
        }

        sedangMuat = true;
        try {
            const respons = await fetch("/api/riwayat?rentang=" + encodeURIComponent(rentang));
            if (respons.ok) {
                data = await respons.json();
                render();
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
            const respons = await fetch("/api/catatan/" + id, { method: "DELETE" });
            if (respons.ok) {
                window.dispatchEvent(new CustomEvent("catatan-berubah"));
                muat();
            }
        } catch (error) {
            return;
        }
    }

    filterRiwayat.addEventListener("click", function (event) {
        const tombol = event.target.closest("[data-rentang]");
        if (!tombol) { return; }
        rentang = tombol.dataset.rentang;
        filterRiwayat.querySelectorAll(".chip").forEach(function (c) {
            c.classList.toggle("aktif", c === tombol);
        });
        muat();
    });

    filterJenisRiwayat.addEventListener("click", function (event) {
        const tombol = event.target.closest("[data-jenis]");
        if (!tombol) { return; }
        filterJenis = tombol.dataset.jenis;
        filterJenisRiwayat.querySelectorAll(".chip").forEach(function (c) {
            c.classList.toggle("aktif", c === tombol);
        });
        render();
    });

    cariRiwayat.addEventListener("input", render);

    window.addEventListener("tampilan-dirender", muat);
    window.addEventListener("hashchange", function () {
        if (window.location.hash === "#/progres") { muat(); }
    });
})();