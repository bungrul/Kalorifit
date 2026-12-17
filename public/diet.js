(function () {
    const panelProfil = document.getElementById("panel-profil");
    const panelDiet = document.getElementById("panel-diet");
    const panelAplikasi = document.getElementById("panel-aplikasi");
    const panelHariIni = document.getElementById("panel-hari-ini");
    const ringkasanDiet = document.getElementById("ringkasan-diet");
    const ringkasanTeks = document.getElementById("ringkasan-teks");
    const formProfil = document.getElementById("form-profil");
    const pesanProfil = document.getElementById("pesan-profil");
    const infoPaket = document.getElementById("info-paket");
    const daftarPaket = document.getElementById("daftar-paket");
    const pesanDiet = document.getElementById("pesan-diet");
    const catatanDiet = document.getElementById("catatan-diet");
    const tombolUbahProfil = document.getElementById("tombol-ubah-profil");
    const tombolGantiProgram = document.getElementById("tombol-ganti-program");

    const kolomNama = document.getElementById("profil-nama");
    const kolomUsia = document.getElementById("profil-usia");
    const kolomJk = document.getElementById("profil-jk");
    const kolomBerat = document.getElementById("profil-berat");
    const kolomTinggi = document.getElementById("profil-tinggi");

    const angkaHariIni = document.getElementById("angka-hari-ini");
    const isiProgres = document.getElementById("isi-progres");
    const teksSisa = document.getElementById("teks-sisa");
    const peringatanKalori = document.getElementById("peringatan-kalori");
    const daftarCatatan = document.getElementById("daftar-catatan");
    const tombolSimpan = document.getElementById("tombol-simpan");
    const pesanSimpan = document.getElementById("pesan-simpan");

    const DESKRIPSI_MODE = {
        normal: "Pelan dan nyaman, sekitar 0,25 kg per minggu.",
        sedang: "Seimbang, sekitar 0,5 kg per minggu.",
        intensif: "Tercepat dan masih dalam batas aman, sekitar 0,9 kg per minggu."
    };

    let hasilTerakhir = [];
    let totalSebelumnya = null;

    async function ambilJson(alamat, opsi) {
        const respons = await fetch(alamat, opsi);
        const data = await respons.json().catch(function () {
            return {};
        });
        return { ok: respons.ok, data: data };
    }

    function bunyiPeringatan() {
        try {
            const Konteks = window.AudioContext || window.webkitAudioContext;
            if (!Konteks) {
                return;
            }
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
            osilator.onended = function () {
                konteks.close();
            };
        } catch (error) {
            return;
        }
    }

    function sembunyikanSemua() {
        panelProfil.hidden = true;
        panelDiet.hidden = true;
        panelAplikasi.hidden = true;
        panelHariIni.hidden = true;
        ringkasanDiet.hidden = true;
    }

    function segarkanAnimasi() {
        if (typeof ScrollTrigger !== "undefined") {
            ScrollTrigger.refresh();
        }
    }

    function tampilkanHariIni(data, dariSimpan) {
        const sebelum = totalSebelumnya;
        totalSebelumnya = data.total;

        peringatanKalori.hidden = true;
        isiProgres.className = "isi-progres";

        if (data.batas === null) {
            angkaHariIni.textContent = data.total + " kkal";
            teksSisa.textContent = "";
            isiProgres.style.width = "0%";
        } else {
            angkaHariIni.textContent = data.total + " / " + data.batas + " kkal";
            const persen = Math.min(100, Math.round((data.total / data.batas) * 100));
            isiProgres.style.width = persen + "%";

            if (data.total >= data.batas) {
                isiProgres.classList.add("lewat");
                teksSisa.textContent = "Melewati batas " + (data.total - data.batas) + " kkal.";
                peringatanKalori.textContent =
                    "Batas kalori hari ini sudah tercapai. Tidak apa-apa. " +
                    "Besok kamu bisa mulai lagi dengan porsi yang seimbang.";
                peringatanKalori.hidden = false;
            } else if (data.total >= data.batas * 0.9) {
                isiProgres.classList.add("hampir");
                teksSisa.textContent = "Sisa " + data.sisa + " kkal.";
                peringatanKalori.textContent = "Kamu hampir mencapai batas kalori hari ini.";
                peringatanKalori.hidden = false;
            } else {
                teksSisa.textContent = "Sisa " + data.sisa + " kkal.";
            }

            if (dariSimpan && sebelum !== null && sebelum < data.batas && data.total >= data.batas) {
                bunyiPeringatan();
            }
        }

        daftarCatatan.textContent = "";

        if (data.catatan.length === 0) {
            const kosong = document.createElement("li");
            kosong.className = "kosong";
            kosong.textContent = "Belum ada makanan tercatat hari ini.";
            daftarCatatan.appendChild(kosong);
        }

        data.catatan.forEach(function (item) {
            const baris = document.createElement("li");

            const teks = document.createElement("span");
            teks.textContent =
                item.jam + " · " + item.nama + " (" + item.jumlah + " " +
                item.satuan + ") · " + item.kalori + " kkal";

            const tombolHapus = document.createElement("button");
            tombolHapus.type = "button";
            tombolHapus.className = "tombol-kecil";
            tombolHapus.textContent = "Hapus";
            tombolHapus.addEventListener("click", function () {
                hapusCatatan(item.id);
            });

            baris.appendChild(teks);
            baris.appendChild(tombolHapus);
            daftarCatatan.appendChild(baris);
        });
    }

    async function muatHariIni() {
        try {
            const hasil = await ambilJson("/api/hari-ini");
            if (hasil.ok) {
                tampilkanHariIni(hasil.data, false);
            }
        } catch (error) {
            return;
        }
    }

    async function hapusCatatan(id) {
        try {
            const hasil = await ambilJson("/api/catatan/" + id, { method: "DELETE" });
            if (hasil.ok) {
                tampilkanHariIni(hasil.data, false);
            }
        } catch (error) {
            return;
        }
    }

    function tampilkanFormProfil(profil) {
        sembunyikanSemua();
        pesanProfil.textContent = "";

        if (profil) {
            kolomNama.value = profil.nama;
            kolomUsia.value = profil.usia;
            kolomJk.value = profil.jenis_kelamin;
            kolomBerat.value = profil.berat_kg;
            kolomTinggi.value = profil.tinggi_cm;
        }

        panelProfil.hidden = false;
        segarkanAnimasi();
    }

    async function pilihProgram(paket) {
        const yakin = window.confirm(
            "Pilih program " + paket.nama_mode + ": turun " + paket.target_kg +
            " kg dalam " + paket.hari + " hari, dengan batas " +
            paket.batas_kalori + " kkal per hari?"
        );
        if (!yakin) {
            return;
        }

        pesanDiet.textContent = "";
        try {
            const hasil = await ambilJson("/api/program", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mode: paket.mode, target_kg: paket.target_kg })
            });
            if (!hasil.ok) {
                pesanDiet.textContent = hasil.data.error || "Gagal memilih program.";
                return;
            }
            tentukanTampilan();
        } catch (error) {
            pesanDiet.textContent = "Tidak bisa terhubung ke server.";
        }
    }

    async function tampilkanPaket() {
        sembunyikanSemua();
        pesanDiet.textContent = "";
        daftarPaket.textContent = "";

        const hasil = await ambilJson("/api/paket");
        panelDiet.hidden = false;

        if (!hasil.ok) {
            pesanDiet.textContent = hasil.data.error || "Gagal memuat paket.";
            return;
        }

        const data = hasil.data;
        infoPaket.textContent =
            "Perkiraan kebutuhan kalori harianmu: " + data.tdee +
            " kkal. BMI: " + data.bmi + ".";
        catatanDiet.textContent = data.catatan;

        const perMode = {};
        data.paket.forEach(function (paket) {
            if (!perMode[paket.mode]) {
                perMode[paket.mode] = [];
            }
            perMode[paket.mode].push(paket);
        });

        Object.keys(perMode).forEach(function (kode) {
            const daftar = perMode[kode];

            const grup = document.createElement("div");
            grup.className = "grup-mode";

            const judul = document.createElement("h3");
            judul.textContent = daftar[0].nama_mode;
            grup.appendChild(judul);

            const deskripsi = document.createElement("p");
            deskripsi.className = "deskripsi";
            deskripsi.textContent = DESKRIPSI_MODE[kode] || "";
            grup.appendChild(deskripsi);

            const wadah = document.createElement("div");
            wadah.className = "daftar-tombol";
            const alasanTampil = [];

            daftar.forEach(function (paket) {
                const tombol = document.createElement("button");
                tombol.type = "button";
                tombol.className = "tombol-paket";
                tombol.textContent =
                    paket.target_kg + " kg · " + paket.hari + " hari · " +
                    paket.batas_kalori + " kkal/hari";

                if (paket.tersedia) {
                    tombol.addEventListener("click", function () {
                        pilihProgram(paket);
                    });
                } else {
                    tombol.disabled = true;
                    if (alasanTampil.indexOf(paket.alasan) === -1) {
                        alasanTampil.push(paket.alasan);
                    }
                }
                wadah.appendChild(tombol);
            });
            grup.appendChild(wadah);

            alasanTampil.forEach(function (alasan) {
                const teks = document.createElement("p");
                teks.className = "alasan-paket";
                teks.textContent = "Tidak tersedia untukmu: " + alasan;
                grup.appendChild(teks);
            });

            daftarPaket.appendChild(grup);
        });

        segarkanAnimasi();
    }

    function tampilkanAplikasi(program) {
        sembunyikanSemua();
        ringkasanTeks.textContent =
            "Program " + program.nama_mode + ": turun " + program.target_kg +
            " kg dalam " + program.hari + " hari. Batas kalori harian: " +
            program.batas_kalori + " kkal.";

        ringkasanDiet.hidden = false;
        panelHariIni.hidden = false;
        panelAplikasi.hidden = false;

        hasilTerakhir = [];
        totalSebelumnya = null;
        tombolSimpan.hidden = true;
        pesanSimpan.textContent = "";

        muatHariIni();
        segarkanAnimasi();
    }

    async function tentukanTampilan() {
        sembunyikanSemua();
        if (typeof tutupKamera === "function") {
            tutupKamera();
        }

        try {
            const profil = await ambilJson("/api/profil");
            if (!profil.ok) {
                return;
            }
            if (!profil.data.profil) {
                tampilkanFormProfil(null);
                return;
            }

            const program = await ambilJson("/api/program");
            if (!program.data.program) {
                await tampilkanPaket();
                return;
            }
            tampilkanAplikasi(program.data.program);
        } catch (error) {
            sembunyikanSemua();
        }
    }

    formProfil.addEventListener("submit", async function (event) {
        event.preventDefault();
        pesanProfil.textContent = "";

        try {
            const hasil = await ambilJson("/api/profil", {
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
            tentukanTampilan();
        } catch (error) {
            pesanProfil.textContent = "Tidak bisa terhubung ke server.";
        }
    });

    tombolUbahProfil.addEventListener("click", async function () {
        if (typeof tutupKamera === "function") {
            tutupKamera();
        }
        const hasil = await ambilJson("/api/profil");
        tampilkanFormProfil(hasil.data.profil || null);
    });

    tombolGantiProgram.addEventListener("click", function () {
        if (typeof tutupKamera === "function") {
            tutupKamera();
        }
        tampilkanPaket();
    });

    window.addEventListener("hasil-analisis", function (event) {
        const daftar = (event.detail && event.detail.makanan) || [];
        hasilTerakhir = daftar.filter(function (item) {
            return item.kalori !== null;
        });
        pesanSimpan.textContent = "";
        tombolSimpan.hidden = hasilTerakhir.length === 0;
    });

    tombolSimpan.addEventListener("click", async function () {
        if (hasilTerakhir.length === 0) {
            return;
        }

        pesanSimpan.textContent = "";
        tombolSimpan.disabled = true;

        try {
            const hasil = await ambilJson("/api/catatan", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    makanan: hasilTerakhir.map(function (item) {
                        return { nama: item.nama, jumlah: item.jumlah };
                    })
                })
            });

            if (!hasil.ok) {
                pesanSimpan.textContent = hasil.data.error || "Gagal menyimpan.";
                return;
            }

            tombolSimpan.hidden = true;
            hasilTerakhir = [];
            pesanSimpan.textContent = "Tersimpan ke catatan hari ini.";
            if (hasil.data.dilewati > 0) {
                pesanSimpan.textContent +=
                    " " + hasil.data.dilewati + " makanan dilewati karena data porsinya belum lengkap.";
            }
            tampilkanHariIni(hasil.data, true);
        } catch (error) {
            pesanSimpan.textContent = "Tidak bisa terhubung ke server.";
        } finally {
            tombolSimpan.disabled = false;
        }
    });

    window.addEventListener("akun-berubah", function (event) {
        const username = event.detail && event.detail.username;
        if (username) {
            tentukanTampilan();
        } else {
            sembunyikanSemua();
        }
    });

    tentukanTampilan();
})();