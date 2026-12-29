//omogucavamo koristenje oba modula u app.js
const { Evidencija, PoziviAjax } = window;

// --------------------------------------------------
// 1. PRONALAŽENJE HTML ELEMENATA
// --------------------------------------------------

const forma = document.querySelector('[data-testid="forma"]');
const tabela = document.querySelector('[data-testid="tabela"]');
const poruke = document.querySelector('[data-testid="poruke"]');

const karticaEmisija = document.querySelector(
    '[data-testid="kartica-emisija"]'
);

const karticaUsteda = document.querySelector(
    '[data-testid="kartica-usteda"]'
);

const karticaStatus = document.querySelector(
    '[data-testid="kartica-status"]'
);

// Provjera da li svi potrebni elementi postoje
if (
    !forma ||
    !tabela ||
    !poruke ||
    !karticaEmisija ||
    !karticaUsteda ||
    !karticaStatus
) {
    throw new Error("Nedostaju potrebni HTML elementi!");
}


// --------------------------------------------------
// 2. KREIRANJE INSTANCE MODULA EVIDENCIJA
// --------------------------------------------------

const evidencija = Evidencija(tabela);
// Simulacija identite korisnika za potrebe zakljucavanja
function dajUserId() {

    let userId = Number(
        sessionStorage.getItem("ecotrack.userId")
    );

    // Ako korisnik jos nema validan identifikator, generisemo ga
    if(!Number.isSafeInteger(userId) || userId <= 0) {

        const vrijednosti = new Uint32Array(1);

        //uzimamo random vrijednost
        window.crypto.getRandomValues(vrijednosti);

        userId = vrijednosti[0] + 1;

        //postavljamo da je ecotrack.userId na userID koji smo generisali
        sessionStorage.setItem(
            "ecotrack.userId",
            String(userId)
        );
    }

    return userId;
}

const userId = dajUserId();
const CILJ_USTEDE_PROCENAT = 25;
const analizaEnergent = document.querySelector('[data-testid="analiza-energent"]');
const analizaRezultat = document.querySelector('[data-testid="analiza-rezultat"]');

// JavaScript prikazuje sve greške; bez njega ostaje ugrađena HTML validacija.
forma.noValidate = true;

const poljeDatuma = forma.elements["datum"];
if (poljeDatuma) {
    const godina = new Date().getFullYear();
    poljeDatuma.min = `${godina}-01-01`;
    poljeDatuma.max = `${godina}-12-31`;
    const uputa = document.getElementById("datum-hint");
    if (uputa) uputa.textContent = `Dozvoljen je samo datum u ${godina}. godini.`;
}


// --------------------------------------------------
// 3. POMOĆNA FUNKCIJA ZA FORMATIRANJE BROJEVA
// --------------------------------------------------

function formatirajBroj(broj) {
    return broj.toFixed(2).replace(".", ",");
}

let timerPoruke = null;

function ocistiPoruke() {
    clearTimeout(timerPoruke);
    timerPoruke = null;
    poruke.classList.remove("poruka-greska", "poruka-uspjeh");
    poruke.replaceChildren();
}

function ocistiValidaciju() {
    forma.querySelectorAll('[aria-invalid="true"]').forEach(polje => {
        polje.removeAttribute("aria-invalid");
    });
    ocistiPoruke();
}

function prikaziUspjeh(tekst) {
    ocistiPoruke();
    poruke.textContent = tekst;
    poruke.classList.add("poruka-uspjeh");
    timerPoruke = setTimeout(ocistiPoruke, 4000);
}

function prikaziGreske(greske) {
    ocistiPoruke();
    const naslov = document.createElement("strong");
    naslov.textContent = "Mjerenje nije sačuvano.";
    const uputa = document.createElement("p");
    uputa.textContent = "Ispravi sljedeće podatke i pokušaj ponovo:";
    const lista = document.createElement("ul");
    const nazivi = { energent: "Energent", kolicina: "Količina", datum: "Datum", incident: "Incident" };

    for (const greska of greske) {
        const stavka = document.createElement("li");
        const naziv = nazivi[greska.polje];
        stavka.textContent = naziv ? `${naziv}: ${greska.poruka}` : greska.poruka;
        lista.appendChild(stavka);

        const polje = forma.elements[greska.polje];
        if (polje) polje.setAttribute("aria-invalid", "true");
    }

    poruke.classList.add("poruka-greska");
    poruke.replaceChildren(naslov, uputa, lista);
}

function azurirajPrikazDatuma() {
    const polje = forma.elements["datum"];
    const prikaz = document.getElementById("datum-prikaz");
    if (!polje || !prikaz) return;

    const dijelovi = /^(\d{4})-(\d{2})-(\d{2})$/.exec(polje.value);
    if (!dijelovi) {
        prikaz.textContent = "";
        return;
    }

    const [, godina, mjesec, dan] = dijelovi.map(Number);
    const datum = new Date(godina, mjesec - 1, dan);
    if (datum.getFullYear() !== godina || datum.getMonth() !== mjesec - 1 || datum.getDate() !== dan) {
        prikaz.textContent = "";
        return;
    }

    const dd = String(datum.getDate()).padStart(2, "0");
    const mm = String(datum.getMonth() + 1).padStart(2, "0");
    prikaz.textContent = `Odabrani datum: ${dd}/${mm}/${datum.getFullYear()}`;
}

function obradiInterakcijuPolja(event) {
    const polje = event.target;
    if (!polje.matches('input:not([type="submit"]), select, textarea')) return;
    if (poruke.classList.contains("poruka-greska")) ocistiPoruke();
    polje.removeAttribute("aria-invalid");
    if (polje.name === "datum" && event.type !== "click") azurirajPrikazDatuma();
}

forma.addEventListener("click", obradiInterakcijuPolja);
forma.addEventListener("input", obradiInterakcijuPolja);
forma.addEventListener("change", obradiInterakcijuPolja);
azurirajPrikazDatuma();


// --------------------------------------------------
// 4. AŽURIRANJE TRI STATISTIČKE KARTICE
// --------------------------------------------------

function azurirajKartice() {

    // Ukupna emisija CO2
    const ukupnaEmisija = evidencija.dajUkupnuEmisiju();

    karticaEmisija.textContent =
        `${formatirajBroj(ukupnaEmisija)} kg CO₂`;

    // Ušteda energije = 20% ukupne emisije
    const usteda = ukupnaEmisija * 0.20;

    karticaUsteda.textContent =
        `${formatirajBroj(usteda)} kg CO₂`;

    azurirajEkoloskiCilj(ukupnaEmisija, usteda);

    // Status postrojenja
    const postojiIncident = evidencija.dajMjerenja().some(
        mjerenje => mjerenje.incident === true
    );

    karticaStatus.textContent = postojiIncident
        ? "Kritično"
        : "Normalno";

    const opisStatusa = document.querySelector('[data-testid="status-opis"]');
    if (opisStatusa) {
        opisStatusa.textContent = postojiIncident
            ? "Fabrika ima zabilježen incident."
            : "Postrojenje radi u normalnom režimu.";
    }
}

function azurirajEkoloskiCilj(ukupnaEmisija, usteda) {
    const progress = document.querySelector('[data-testid="cilj-napredak"]');
    const napredakTekst = document.querySelector('[data-testid="cilj-napredak-tekst"]');
    if (!progress || !napredakTekst) return;

    if (!Number.isFinite(ukupnaEmisija) || !Number.isFinite(usteda) || ukupnaEmisija <= 0) {
        progress.value = 0;
        progress.textContent = "0%";
        napredakTekst.textContent = "—";
        progress.setAttribute("aria-label", "Nema dovoljno podataka za procjenu ekološkog cilja");
        return;
    }

    const procenatUstede = (usteda / ukupnaEmisija) * 100;
    const napredak = Math.max(0, Math.min(100, (procenatUstede / CILJ_USTEDE_PROCENAT) * 100));
    const prikaziProcenat = broj => Number(broj.toFixed(2)).toLocaleString("bs-BA", { maximumFractionDigits: 2 });

    progress.value = napredak;
    progress.setAttribute("aria-label", "Napredak prema ekološkom cilju");
    progress.textContent = `${prikaziProcenat(napredak)}%`;
    napredakTekst.textContent = `${prikaziProcenat(napredak)}%`;
}

function azurirajAnalizu() {
    if (!analizaEnergent || !analizaRezultat) return;

    const energent = analizaEnergent.value;
    if (!energent) {
        analizaRezultat.textContent = "Odaberite energent za prikaz analize potrošnje.";
        return;
    }

    const rezultat = evidencija.detektujSezonalnost(energent);
    if (!rezultat) {
        analizaRezultat.textContent = "Energent nije korišten u vašem svakodnevnom poslovanju.";
        return;
    }

    const mjeseci = ["Januar", "Februar", "Mart", "April", "Maj", "Juni", "Juli", "August", "Septembar", "Oktobar", "Novembar", "Decembar"];
    const jedinice = { struja: "kWh", plin: "m³", voda: "m³" };
    const naslov = document.createElement("span");
    naslov.className = "analysis-result-label";
    naslov.textContent = "MJESEC NAJVEĆE PROSJEČNE POTROŠNJE";
    const mjesec = document.createElement("strong");
    mjesec.className = "analysis-result-month";
    mjesec.textContent = mjeseci[rezultat.mjesec - 1];
    const potrosnja = document.createElement("p");
    const vrijednost = document.createElement("strong");
    vrijednost.textContent = `${formatirajBroj(rezultat.prosjek)} ${jedinice[energent]}`;
    potrosnja.append(vrijednost, document.createTextNode(" po mjerenju"));
    analizaRezultat.replaceChildren(naslov, mjesec, potrosnja);
}

function azurirajBrziPregled() {
    const broj = document.querySelector('[data-testid="pregled-broj-mjerenja"]');
    const zadnje = document.querySelector('[data-testid="pregled-zadnje-mjerenje"]');
    if (!broj || !zadnje) return;
    const mjerenja = evidencija.dajMjerenja();
    let najnovijiDatum = null;

    for (const mjerenje of mjerenja) {
        if (najnovijiDatum === null || mjerenje.datum > najnovijiDatum) {
            najnovijiDatum = mjerenje.datum;
        }
    }

    broj.textContent = evidencija.brojMjerenja();

    if (najnovijiDatum === null) {
        zadnje.textContent = "—";
        return;
    }

    const dan = String(najnovijiDatum.getDate()).padStart(2, "0");
    const mjesec = String(najnovijiDatum.getMonth() + 1).padStart(2, "0");
    const godina = najnovijiDatum.getFullYear();
    const vrijeme = document.createElement("time");
    vrijeme.dateTime = `${godina}-${mjesec}-${dan}`;
    vrijeme.textContent = `${dan}.${mjesec}.`;
    zadnje.replaceChildren(vrijeme);
}

function osvjeziPrikaz() {
    azurirajKartice();
    azurirajBrziPregled();
    azurirajAnalizu();
}

if (analizaEnergent && analizaRezultat) {
    analizaEnergent.addEventListener("change", azurirajAnalizu);
}


// --------------------------------------------------
// 5. KREIRANJE DUGMETA ZA BRISANJE
// --------------------------------------------------

function dodajDugmeZaBrisanje(red) {

    // Provjeravamo da li red već ima dugme
    if (red.querySelector(".delete-button")) {
        return;
    }

    const celija = document.createElement("td");

    const dugme = document.createElement("button");

    dugme.type = "button";
    dugme.className = "delete-button";
    dugme.textContent = "Obriši";
    dugme.setAttribute("aria-label", "Obriši mjerenje");

    celija.appendChild(dugme);

    red.appendChild(celija);
}


// Dodajemo dugmad svim početnim redovima
for (const red of tabela.tBodies[0].rows) {
    dodajDugmeZaBrisanje(red);
}


// --------------------------------------------------
// 6. ANIMACIJA NOVOG REDA
// --------------------------------------------------

function animirajNoviRed(red) {

    red.classList.add("--new");

    setTimeout(() => {
        red.classList.remove("--new");
    }, 2000);
}


// --------------------------------------------------
// 7. CUSTOM EVENT ZA DODAVANJE
// --------------------------------------------------

function posaljiDogadjajDodavanja(mjerenje) {

    const dogadjaj = new CustomEvent("mjerenje:dodano", {
        detail: {
            mjerenje: {
                id: mjerenje.id,
                energent: mjerenje.energent,
                kolicina: mjerenje.kolicina,
                datum: new Date(mjerenje.datum.getTime()),
                incident: mjerenje.incident
            }
        },
        bubbles: true
    });

    tabela.dispatchEvent(dogadjaj);
}


// --------------------------------------------------
// 8. CUSTOM EVENT ZA BRISANJE
// --------------------------------------------------

function posaljiDogadjajBrisanja(id) {

    const dogadjaj = new CustomEvent("mjerenje:uklonjeno", {
        detail: {
            id: id
        },
        bubbles: true
    });

    tabela.dispatchEvent(dogadjaj);
}

//POMOCNA FUNKCIJA ZA CEKANJE AJAX ODGOVORA

function sacekajAjax(poziv) {

    return new Promise((resolve, reject) => {

        const rezultat = poziv((status, odgovor) => {

            resolve({
                status,
                odgovor
            });
        });

        if(rezultat && typeof rezultat.catch === "function") {

            rezultat.catch(reject);
        }
    });
}

// Prikaz gresaka koje nisu vezane za konkretno polje forme
function prikaziGreskuZahtjeva(tekst) {

    ocistiPoruke();

    poruke.textContent = tekst;

    poruke.classList.add("poruka-greska");
}

// Pretvaranje ISO datuma sa servera u lokalni Date objekat
function parsirajServerskiDatum(tekst) {

    if (typeof tekst !== "string") {

        return null;
    }

    const dijelovi = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tekst);

    if (!dijelovi) {

        return null;
    }

    const [, godina, mjesec, dan] = dijelovi.map(Number);

    const datum = new Date(godina, mjesec - 1, dan);

    if (
        datum.getFullYear() !== godina ||
        datum.getMonth() !== mjesec - 1 ||
        datum.getDate() !== dan
    ) {

        return null;
    }

    return datum;
}
// --------------------------------------------------
// 9. OBRADA FORME I DEBOUNCE OD 300 ms
// --------------------------------------------------

let debounceTimer = null;

// Sprecava istovremeno izvrsavanje vise operacija nad mjerenjima
let operacijaUToku = false;

const dugmeSubmit = forma.querySelector(
    'button[type="submit"]'
);


forma.addEventListener("submit", async function (event) {

    // Sprecavamo standardno slanje forme
    event.preventDefault();


    // Prvi submit obradjujemo odmah
    const prviPokusaj = debounceTimer === null;

    clearTimeout(debounceTimer);

    debounceTimer = setTimeout(() => {

        debounceTimer = null;

    }, 300);


    // Sprecavamo visestruke zahtjeve
    if (!prviPokusaj || operacijaUToku) {

        return;
    }


    // Preuzimamo vrijednosti iz forme
    const energent = forma.elements["energent"].value;

    const kolicina = forma.elements["kolicina"].value;

    const datum = forma.elements["datum"].value;

    const incident = forma.elements["incident"].checked;


    // Objekat koji saljemo serveru
    const novoMjerenje = {

        energent,

        kolicina,

        datum,

        incident
    };


    ocistiValidaciju();

    operacijaUToku = true;

    if (dugmeSubmit) {

        dugmeSubmit.disabled = true;
    }


    let serverPotvrdio = false;


    try {

        // Saljemo zahtjev prema backendu
        const { status, odgovor } = await sacekajAjax(
            callback => PoziviAjax.dodajMjerenje(
                novoMjerenje,
                callback
            )
        );


        // ------------------------------------------
        // NEUSPJESNA SERVERSKA VALIDACIJA
        // ------------------------------------------

        if (
            status === 400 &&
            Array.isArray(odgovor?.greske)
        ) {

            // Prikazujemo sve greske koje je server vratio
            prikaziGreske(odgovor.greske);

            // Fokusiramo prvo neispravno polje
            const prvoPolje = odgovor.greske[0]?.polje;

            if (prvoPolje && forma.elements[prvoPolje]) {

                forma.elements[prvoPolje].focus();
            }

            return;
        }


        // ------------------------------------------
        // OSTALE GRESKE
        // ------------------------------------------

        if (status !== 200) {

            prikaziGreskuZahtjeva(
                status === 0
                    ? "Nije moguće potvrditi da li je mjerenje sačuvano. Osvježi stranicu."
                    : odgovor?.message || "Dodavanje mjerenja nije uspjelo."
            );

            return;
        }


        // ------------------------------------------
        // USPJESAN UNOS NA SERVERU
        // ------------------------------------------

        serverPotvrdio = true;

        const serverskoMjerenje = odgovor?.mjerenje;

        const serverskiId = odgovor?.id;


        // Provjeravamo strukturu serverskog odgovora
        if (
            !serverskoMjerenje ||
            !Number.isSafeInteger(serverskiId) ||
            serverskiId <= 0 ||
            serverskoMjerenje.id !== serverskiId
        ) {

            throw new Error("Neispravan serverski odgovor.");
        }


        // Pretvaramo datum u format koji koristi Evidencija.js
        const lokalnoMjerenje = {

            energent: serverskoMjerenje.energent,

            kolicina: serverskoMjerenje.kolicina,

            datum: parsirajServerskiDatum(
                serverskoMjerenje.datum
            ),

            incident: serverskoMjerenje.incident
        };


        // Lokalno dodavanje sa identifikatorom koji je server kreirao
        const rezultat = evidencija.dodajMjerenje(
            lokalnoMjerenje,
            serverskiId
        );


        // Server je sacuvao podatke, ali lokalni prikaz nije uskladjen
        if (!rezultat.uspjesno) {

            throw new Error(
                "Lokalna evidencija nije uskladjena sa serverom."
            );
        }


        // Pronalazimo novi red prema serverskom identifikatoru
        const red = tabela.querySelector(
            `tbody tr[data-id="${serverskiId}"]`
        );

        if (!red) {

            throw new Error("Novi red nije pronadjen.");
        }


        // Dodajemo dugme za brisanje
        dodajDugmeZaBrisanje(red);


        // Animiramo novi red
        animirajNoviRed(red);


        // Preuzimamo upravo dodano mjerenje
        const mjerenje = evidencija.dajMjerenja().find(
            element => element.id === serverskiId
        );


        // Azuriramo sve kartice i dodatne analize
        osvjeziPrikaz();


        // Cistimo formu
        forma.reset();

        azurirajPrikazDatuma();


        // Potvrdna poruka
        prikaziUspjeh(
            "Mjerenje je uspješno dodano."
        );


        // Pokrecemo CustomEvent
        posaljiDogadjajDodavanja(mjerenje);


    } catch (greska) {

        console.error(greska);

        if (serverPotvrdio) {

            // Ne zelimo da korisnik ponovo posalje vec sacuvano mjerenje
            forma.reset();

            azurirajPrikazDatuma();

            prikaziGreskuZahtjeva(
                "Server je potvrdio unos, ali prikaz nije usklađen. Osvježi stranicu."
            );

        } else {

            prikaziGreskuZahtjeva(
                "Došlo je do greške. Provjeri serversko stanje prije ponovnog unosa."
            );
        }


    } finally {

        // Izvrsava se bez obzira na rezultat operacije
        operacijaUToku = false;

        if (dugmeSubmit) {

            dugmeSubmit.disabled = false;
        }
    }

});
// --------------------------------------------------
// 10. BRISANJE MJERENJA
// --------------------------------------------------

// Koristimo delegiranje dogadjaja na tabeli
tabela.addEventListener("click", async function (event) {

    const dugme = event.target.closest(".delete-button");


    // Ako klik nije bio na dugmetu za brisanje, prekidamo
    if (!dugme || dugme.disabled || operacijaUToku) {

        return;
    }


    // Pronalazimo red kojem dugme pripada
    const red = dugme.closest("tr");

    if (!red) {

        return;
    }


    // Preuzimamo serverski identifikator
    const id = Number(red.dataset.id);

    if (!Number.isSafeInteger(id) || id <= 0) {

        prikaziGreskuZahtjeva(
            "Identifikator mjerenja nije ispravan."
        );

        return;
    }


    operacijaUToku = true;

    dugme.disabled = true;


    let imamLock = false;

    let obrisanoNaServeru = false;


    try {

        // ------------------------------------------
        // 1. ZAKLJUCAVANJE MJERENJA
        // ------------------------------------------

        const rezultatLocka = await sacekajAjax(
            callback => PoziviAjax.zakljucajMjerenje(
                id,
                userId,
                callback
            )
        );


        // Ako zakljucavanje nije uspjelo, ne nastavljamo
        if (rezultatLocka.status !== 200) {

            prikaziGreskuZahtjeva(
                rezultatLocka.odgovor?.message ||
                "Mjerenje nije moguće zaključati."
            );

            return;
        }


        imamLock = true;


        // ------------------------------------------
        // 2. BRISANJE MJERENJA NA SERVERU
        // ------------------------------------------

        const rezultatBrisanja = await sacekajAjax(
            callback => PoziviAjax.obrisiMjerenje(
                id,
                userId,
                callback
            )
        );


        // Ako server nije potvrdio brisanje, ne mijenjamo UI
        if (rezultatBrisanja.status !== 200) {

            prikaziGreskuZahtjeva(
                rezultatBrisanja.status === 0
                    ? "Brisanje nije potvrđeno. Osvježi stranicu i provjeri stanje."
                    : rezultatBrisanja.odgovor?.message ||
                      "Brisanje mjerenja nije uspjelo."
            );

            return;
        }


        // Server automatski otkljucava obrisano mjerenje
        imamLock = false;

        obrisanoNaServeru = true;


        // ------------------------------------------
        // 3. UKLANJANJE IZ LOKALNE EVIDENCIJE
        // ------------------------------------------

        const uspjesno = evidencija.ukloniMjerenje(id);


        if (!uspjesno) {

            throw new Error(
                "Mjerenje nije pronadjeno u lokalnoj evidenciji."
            );
        }


        // Azuriramo kartice
        osvjeziPrikaz();


        // Saljemo CustomEvent za brisanje
        posaljiDogadjajBrisanja(id);


        // Poruka o uspjesnom brisanju
        prikaziUspjeh(
            "Mjerenje je uspješno obrisano."
        );


    } catch (greska) {

        console.error(greska);

        prikaziGreskuZahtjeva(
            obrisanoNaServeru
                ? "Mjerenje je obrisano na serveru. Osvježi stranicu radi sinhronizacije."
                : "Došlo je do greške. Provjeri stanje mjerenja."
        );


    } finally {

        // Ako smo zakljucali mjerenje, ali brisanje nije potvrdjeno,
        // pokusavamo osloboditi lock
        if (imamLock) {

            try {

                await sacekajAjax(
                    callback => PoziviAjax.otkljucajMjerenje(
                        id,
                        userId,
                        callback
                    )
                );

            } catch (greska) {

                console.error(
                    "Otkljucavanje nije uspjelo:",
                    greska
                );
            }
        }


        // Omogucavamo naredne korisnicke operacije
        operacijaUToku = false;

        dugme.disabled = false;
    }

});


// --------------------------------------------------
// 11. POČETNO AŽURIRANJE KARTICA
// --------------------------------------------------

osvjeziPrikaz();


// --------------------------------------------------
// 12. PRIMJER SLUŠANJA CUSTOM EVENTA
// --------------------------------------------------

tabela.addEventListener("mjerenje:dodano", function(event) {
    console.log("Dodano mjerenje:", event.detail.mjerenje);
});

tabela.addEventListener("mjerenje:uklonjeno", function(event) {
    console.log("Obrisano mjerenje ID:", event.detail.id);
});
