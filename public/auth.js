(function () {
    const formAkun = document.getElementById("form-akun");
    const kolomUsername = document.getElementById("kolom-username");
    const kolomPassword = document.getElementById("kolom-password");
    const tombolDaftar = document.getElementById("tombol-daftar");
    const pesanAkun = document.getElementById("pesan-akun");

    async function kirimAkun(alamat) {
        pesanAkun.textContent = "";

        try {
            const respons = await fetch(alamat, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: kolomUsername.value.trim(),
                    password: kolomPassword.value
                })
            });
            const data = await respons.json().catch(function () {
                return {};
            });

            if (!respons.ok) {
                pesanAkun.textContent = data.error || "Gagal (kode " + respons.status + ").";
                return;
            }

            kolomPassword.value = "";
            window.dispatchEvent(new CustomEvent("akun-masuk"));
        } catch (error) {
            pesanAkun.textContent = "Tidak bisa terhubung ke server.";
        }
    }

    formAkun.addEventListener("submit", function (event) {
        event.preventDefault();
        kirimAkun("/api/masuk");
    });

    tombolDaftar.addEventListener("click", function () {
        if (!formAkun.reportValidity()) {
            return;
        }
        kirimAkun("/api/daftar");
    });
})();