const LEBAR_MAKS = 800;
const KUALITAS_TETAP = 0.7;
const modeUji = new URLSearchParams(window.location.search).get("uji") === "1";

const inputFoto = document.getElementById("input-foto");
const tombolKamera = document.getElementById("tombol-kamera");
const areaKamera = document.getElementById("area-kamera");
const videoKamera = document.getElementById("video-kamera");
const tombolAmbil = document.getElementById("tombol-ambil");
const tombolTutup = document.getElementById("tombol-tutup");
const areaHasil = document.getElementById("area-hasil");
const gambarKompres = document.getElementById("gambar-kompres");
const infoKompres = document.getElementById("info-kompres");
const infoHemat = document.getElementById("info-hemat");
const statusServer = document.getElementById("status-server");
const hasilMakanan = document.getElementById("hasil-makanan");
const sliderKualitas = document.getElementById("slider-kualitas");
const nilaiKualitas = document.getElementById("nilai-kualitas");
const kontrolKualitas = document.getElementById("kontrol-kualitas");

if (modeUji) {
    kontrolKualitas.hidden = false;
}

let sumberGambar = null;
let ukuranAsliByte = null;
let urlAsli = null;
let urlKompres = null;
let streamKamera = null;

function formatUkuran(byte) {
    return (byte / 1024).toFixed(1) + " KB";
}

function ambilUkuran(sumber) {
    if (sumber.naturalWidth) {
        return { lebar: sumber.naturalWidth, tinggi: sumber.naturalHeight };
    }
    return { lebar: sumber.width, tinggi: sumber.height };
}

async function kirimKeServer(blob) {
    statusServer.textContent = "Mengirim ke server dan mengenali makanan...";
    hasilMakanan.textContent = "";
        window.dispatchEvent(new CustomEvent("hasil-analisis", { detail: { makanan: [] } }));

    const formData = new FormData();
    formData.append("foto", blob, "makanan.webp");

    try {
        const respons = await fetch("/api/analisis", {
            method: "POST",
            body: formData
        });
        const data = await respons.json().catch(function () {
            return {};
        });

        if (!respons.ok) {
            statusServer.textContent =
                "Gagal (kode " + respons.status + "): " + (data.error || "foto ditolak server");
            return;
        }

        statusServer.textContent =
            data.pesan + " (" + data.format + ", " +
            data.lebar + " x " + data.tinggi + " px, " + data.ukuran_kb + " KB)";

       if (data.makanan.length === 0) {
            hasilMakanan.textContent = "Makanan tidak dikenali.";
        } else {
            const baris = data.makanan.map(function (item) {
                const teks = item.nama + ": " + item.jumlah + " " + item.satuan;
                if (item.kalori === null) {
                    return teks + " (data porsi belum lengkap di database)";
                }
                return teks + " (±" + item.gram + " g) ≈ " + item.kalori + " kkal";
            });
            baris.push("Total estimasi: " + data.total_kalori + " kkal");
            if (!data.data_lengkap) {
                baris.push("Sebagian makanan belum punya data porsi, jadi total belum lengkap.");
            }
            hasilMakanan.textContent = baris.join("\n");
        }
                window.dispatchEvent(
            new CustomEvent("hasil-analisis", { detail: { makanan: data.makanan } })
        );
        
    } catch (error) {
        statusServer.textContent = "Tidak bisa terhubung ke server.";
    }
}

function kompresGambar() {
    const kualitas = modeUji ? Number(sliderKualitas.value) / 100 : KUALITAS_TETAP;

    const asli = ambilUkuran(sumberGambar);
    let lebar = asli.lebar;
    let tinggi = asli.tinggi;
    if (lebar > LEBAR_MAKS) {
        const skala = LEBAR_MAKS / lebar;
        lebar = LEBAR_MAKS;
        tinggi = Math.round(tinggi * skala);
    }

    const canvas = document.createElement("canvas");
    canvas.width = lebar;
    canvas.height = tinggi;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(sumberGambar, 0, 0, lebar, tinggi);

    canvas.toBlob(function (blob) {
        if (urlKompres) {
            URL.revokeObjectURL(urlKompres);
        }
        urlKompres = URL.createObjectURL(blob);
        gambarKompres.src = urlKompres;

        infoKompres.textContent =
            "Hasil (" + blob.type + "): " +
            lebar + " x " + tinggi + " px, " + formatUkuran(blob.size);

        if (ukuranAsliByte) {
            const persen = (1 - blob.size / ukuranAsliByte) * 100;
            if (persen >= 0) {
                infoHemat.textContent =
                    "Hemat " + persen.toFixed(1) + "% dari ukuran asli " +
                    formatUkuran(ukuranAsliByte);
            } else {
                infoHemat.textContent =
                    "Ukuran bertambah " + Math.abs(persen).toFixed(1) + "%";
            }
        } else {
            infoHemat.textContent = "";
        }

        kirimKeServer(blob);
    }, "image/webp", kualitas);
}

async function bukaKamera() {
    if (streamKamera) {
        return;
    }
    try {
        streamKamera = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" },
            audio: false
        });
        videoKamera.srcObject = streamKamera;
        areaKamera.hidden = false;
    } catch (error) {
        streamKamera = null;
        alert("Kamera tidak bisa dibuka: " + error.message);
    }
}

function tutupKamera() {
    if (streamKamera) {
        streamKamera.getTracks().forEach(function (track) {
            track.stop();
        });
        streamKamera = null;
    }
    videoKamera.srcObject = null;
    areaKamera.hidden = true;
}

inputFoto.addEventListener("change", function () {
    const file = inputFoto.files[0];
    if (!file) {
        return;
    }

    tutupKamera();

    if (urlAsli) {
        URL.revokeObjectURL(urlAsli);
    }
    urlAsli = URL.createObjectURL(file);

    const gambar = new Image();
    gambar.onload = function () {
        sumberGambar = gambar;
        ukuranAsliByte = file.size;
        areaHasil.hidden = false;
        kompresGambar();
    };
    gambar.src = urlAsli;
});

tombolKamera.addEventListener("click", bukaKamera);
tombolTutup.addEventListener("click", tutupKamera);

tombolAmbil.addEventListener("click", function () {
    if (!videoKamera.videoWidth) {
        return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = videoKamera.videoWidth;
    canvas.height = videoKamera.videoHeight;
    canvas.getContext("2d").drawImage(videoKamera, 0, 0);

    sumberGambar = canvas;
    ukuranAsliByte = null;
    tutupKamera();
    areaHasil.hidden = false;
    kompresGambar();
});

sliderKualitas.addEventListener("input", function () {
    nilaiKualitas.textContent = sliderKualitas.value;
});

sliderKualitas.addEventListener("change", function () {
    if (sumberGambar) {
        kompresGambar();
    }
});