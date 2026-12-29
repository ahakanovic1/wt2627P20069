
function Evidencija(tabelaRef, opcije = {}) {

    // 1. Provjera ispravnosti proslijeđene tabele
    if (!(tabelaRef instanceof HTMLTableElement)) {
        throw new Error("Neispravna tabela!");
    }

    // 2. Privatni podaci modula
    let mjerenja = [];
    let sljedeciId = 1;

    // 3. Podrazumijevani faktori emisije
    const faktoriEmisije = {
        struja: 0.5,
        plin: 2.0,
        voda: 0.001,
        ...opcije.faktoriEmisije
    };

    // 4. Podrazumijevane jedinice
    const jedinice = {
        struja: "kWh",
        plin: "m3",
        voda: "m3",
        ...opcije.jedinice
    };

    // Modul može čitati i tabelu iz testova, bez oslanjanja samo na data-column.
    function normalizujNazivKolone(tekst) {
        return tekst
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");
    }

    function odrediIndekseKolona() {
        const zaglavlje = tabelaRef.tHead?.rows[0];
        const indeksi = {};

        if (!zaglavlje) {
            return indeksi;
        }

        [...zaglavlje.cells].forEach((celija, indeks) => {
            const naziv = normalizujNazivKolone(celija.textContent);

            if (naziv === "datum") indeksi.datum = indeks;
            if (naziv === "energent") indeksi.energent = indeks;
            if (naziv === "kolicina") indeksi.kolicina = indeks;
            if (naziv === "incident") indeksi.incident = indeks;
            if (naziv.startsWith("emisija")) indeksi.emisija = indeks;
        });

        return indeksi;
    }

    const indeksiKolona = odrediIndekseKolona();

    function dohvatiCeliju(red, naziv) {
        return red.querySelector(`[data-column="${naziv}"]`) ||
            (Number.isInteger(indeksiKolona[naziv])
                ? red.cells[indeksiKolona[naziv]]
                : null);
    }

    // Količina mora biti broj čiji se iznos u stotinkama može sigurno predstaviti.
    function validnaKolicina(kolicina) {
        if (typeof kolicina !== "number" || !Number.isFinite(kolicina) || kolicina <= 0) {
            return false;
        }

        const stotinke = kolicina * 100;
        const zaokruzeneStotinke = Math.round(stotinke);
        return zaokruzeneStotinke > 0 && Number.isSafeInteger(zaokruzeneStotinke) &&
            Math.abs(stotinke - zaokruzeneStotinke) <= 1e-8;
    }

    // 5. Parsiranje količine
    function parsirajKolicinu(tekst) {
        const ociscenTekst = tekst.replace(/\u00A0/g, " ").trim();

        const poklapanje = ociscenTekst.match(
            /^(\d+(?:[.,]\d{1,2})?)(?:\s*[a-zA-Z³²]+)?$/
        );

        if (!poklapanje) {
            return null;
        }

        const broj = Number(poklapanje[1].replace(",", "."));

        if (!validnaKolicina(broj)) {
            return null;
        }

        return broj;
    }

    // 6. Parsiranje datuma
    function parsirajDatum(tekst) {
        const vrijednost = tekst.trim();

        let godina, mjesec, dan;

        // Format YYYY-MM-DD
        let rezultat = vrijednost.match(
            /^(\d{4})-(\d{2})-(\d{2})$/
        );

        if (rezultat) {
            [, godina, mjesec, dan] = rezultat;
        } else {
            // Formati DD.MM.YYYY i DD/MM/YYYY
            rezultat = vrijednost.match(
                /^(\d{2})[./](\d{2})[./](\d{4})\.?$/
            );

            if (!rezultat) {
                return null;
            }

            [, dan, mjesec, godina] = rezultat;
        }

        const datum = new Date(
            Number(godina),
            Number(mjesec) - 1,
            Number(dan)
        );

        // Provjera validnosti datuma
        if (
            datum.getFullYear() !== Number(godina) ||
            datum.getMonth() !== Number(mjesec) - 1 ||
            datum.getDate() !== Number(dan)
        ) {
            return null;
        }

        return datum;
    }

    // 7. Parsiranje incidenta
    function parsirajIncident(celija) {
        const checkbox = celija.querySelector(
            'input[type="checkbox"]'
        );

        if (checkbox) {
            return checkbox.checked;
        }

        const tekst = celija.textContent.trim().toLowerCase();

        return ["da", "yes", "1", "x", "✓", ""].includes(tekst);
    }

    // 8. Provjera validnosti Date objekta
    function validanDatum(datum) {
        return datum instanceof Date &&
            Number.isFinite(datum.getTime());
    }

    // 9. Zajednička validacija mjerenja
    function validirajMjerenje(obj) {
        const greske = [];

        if (
            !obj ||
            typeof obj !== "object" ||
            Array.isArray(obj)
        ) {
            return {
                uspjesno: false,
                greske: [{
                    polje: "obj",
                    poruka: "Morate proslijediti objekat mjerenja."
                }]
            };
        }

        // Provjera energenta
        const energent = typeof obj.energent === "string"
            ? obj.energent.trim().toLowerCase()
            : "";

        if (!["struja", "plin", "voda"].includes(energent)) {
            greske.push({
                polje: "energent",
                poruka: "Energent mora biti struja, plin ili voda."
            });
        }

        // Provjera količine
        const kolicina = obj.kolicina;

        if (!validnaKolicina(kolicina)) {
            greske.push({
                polje: "kolicina",
                poruka: "Količina mora biti pozitivan broj sa najviše dvije decimale."
            });
        }

        // Provjera datuma
        if (!validanDatum(obj.datum)) {
            greske.push({
                polje: "datum",
                poruka: "Datum nije ispravan."
            });
        } else if (
            obj.datum.getFullYear() !== new Date().getFullYear()
        ) {
            greske.push({
                polje: "datum",
                poruka: "Datum mora biti unutar tekuće kalendarske godine."
            });
        }

        // Provjera incidenta
        if (typeof obj.incident !== "boolean") {
            greske.push({
                polje: "incident",
                poruka: "Incident mora biti true ili false."
            });
        }

        if (greske.length > 0) {
            return {
                uspjesno: false,
                greske
            };
        }

        // Vraćamo normalizovano mjerenje
        return {
            uspjesno: true,
            greske: [],
            mjerenje: {
                energent,
                kolicina,
                datum: new Date(obj.datum.getTime()),
                incident: obj.incident
            }
        };
    }

    // 10. Formatiranje datuma
    function formatirajDatum(datum) {
        const dan = String(datum.getDate()).padStart(2, "0");
        const mjesec = String(datum.getMonth() + 1).padStart(2, "0");
        const godina = datum.getFullYear();

        return {
            tekst: `${dan}.${mjesec}.${godina}.`,
            iso: `${godina}-${mjesec}-${dan}`
        };
    }

    // 11. Popunjavanje postojećeg HTML reda
    function popuniRed(red, mjerenje) {
        const datumCelija = dohvatiCeliju(red, "datum");
        const energentCelija = dohvatiCeliju(red, "energent");
        const kolicinaCelija = dohvatiCeliju(red, "kolicina");
        const incidentCelija = dohvatiCeliju(red, "incident");
        const emisijaCelija = dohvatiCeliju(red, "emisija");

        if (
            !datumCelija ||
            !energentCelija ||
            !kolicinaCelija ||
            !incidentCelija
        ) {
            throw new Error("Red tabele nema očekivane ćelije.");
        }

        red.dataset.id = mjerenje.id;

        // Datum
        const datum = formatirajDatum(mjerenje.datum);

        let time = datumCelija.querySelector("time");

        if (!time) {
            time = document.createElement("time");
            datumCelija.replaceChildren(time);
        }

        time.dateTime = datum.iso;
        time.textContent = datum.tekst;

        // Energent
        energentCelija.textContent =
            mjerenje.energent.charAt(0).toUpperCase() +
            mjerenje.energent.slice(1);

        // Količina
        kolicinaCelija.textContent =
            `${mjerenje.kolicina.toFixed(2).replace(".", ",")} ${jedinice[mjerenje.energent]}`;

        // Emisija CO2
        const emisija =
            mjerenje.kolicina * faktoriEmisije[mjerenje.energent];

        if (emisijaCelija) {
            emisijaCelija.dataset.column = "emisija";
            emisijaCelija.textContent =
                `${emisija.toFixed(2).replace(".", ",")} kg`;
        }

        // Incident
        let oznaka = incidentCelija.querySelector("label");

        if (!oznaka) {
            oznaka = document.createElement("label");
            incidentCelija.replaceChildren(oznaka);
        }

        oznaka.className = mjerenje.incident
            ? "status-badge incident"
            : "status-badge normal";

        let checkbox = oznaka.querySelector(
            'input[type="checkbox"]'
        );

        if (!checkbox) {
            checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.className = "sr-only";
            checkbox.disabled = true;

            oznaka.prepend(checkbox);
        }

        checkbox.checked = mjerenje.incident;

        // Uklanjamo stari tekst, ali zadržavamo checkbox
        [...oznaka.childNodes].forEach(cvor => {
            if (cvor !== checkbox) {
                cvor.remove();
            }
        });

        oznaka.appendChild(
            document.createTextNode(
                mjerenje.incident ? "Incident" : "Normalno"
            )
        );
    }

    // 12. Kreiranje novog HTML reda
    function kreirajRed(mjerenje) {
        const red = document.createElement("tr");

        const zaglavlje = tabelaRef.tHead?.rows[0];
        const indeksiZaRed = zaglavlje
            ? [...zaglavlje.cells]
                .map((celija, indeks) => ({ celija, indeks }))
                .filter(({ celija }) =>
                    normalizujNazivKolone(celija.textContent) !== "akcije"
                )
                .map(({ indeks }) => indeks)
            : [0, 1, 2, 3, 4, 5];

        for (const indeks of indeksiZaRed) {
            const kolona = Object.keys(indeksiKolona).find(
                naziv => indeksiKolona[naziv] === indeks
            );
            const jeRedniBroj = indeks === 0 && !kolona;
            const celija = document.createElement(jeRedniBroj ? "th" : "td");

            if (jeRedniBroj) {
                celija.scope = "row";
                celija.textContent = mjerenje.id;
            }

            if (kolona) {
                celija.dataset.column = kolona;
            }

            red.appendChild(celija);
        }

        popuniRed(red, mjerenje);

        return red;
    }

// 13. Učitavanje početnih mjerenja iz tabele
function ucitajPocetnaMjerenja() {

    const redovi = tabelaRef.tBodies[0]?.rows;

    if (!redovi) {
        return;
    }

    // Prikupljamo sve postojece validne ID-eve iz HTML tabele
    const rezervisaniId = new Set(
        Array.from(
            redovi,
            red => Number(red.dataset.id)
        ).filter(
            id => Number.isSafeInteger(id) && id > 0
        )
    );

    // Evidencija vec iskoristenih identifikatora
    const iskoristeniId = new Set();

    for (const red of redovi) {

        const energentCelija = dohvatiCeliju(red, "energent");
        const kolicinaCelija = dohvatiCeliju(red, "kolicina");
        const datumCelija = dohvatiCeliju(red, "datum");
        const incidentCelija = dohvatiCeliju(red, "incident");

        // Ako nedostaje neka obavezna ćelija, preskačemo red
        if (
            !energentCelija ||
            !kolicinaCelija ||
            !datumCelija ||
            !incidentCelija
        ) {
            continue;
        }

        const energent = energentCelija.textContent
            .trim()
            .toLowerCase();

        const kolicina = parsirajKolicinu(
            kolicinaCelija.textContent
        );

        const datumTekst =
            datumCelija.querySelector("time")?.getAttribute("datetime") ||
            datumCelija.textContent;

        const datum = parsirajDatum(datumTekst);

        const incident = parsirajIncident(incidentCelija);

        // Neispravna mjerenja se ne učitavaju
        if (
            !["struja", "plin", "voda"].includes(energent) ||
            kolicina === null ||
            datum === null
        ) {
            continue;
        }

        // Preuzimamo postojeci serverski identifikator iz HTML reda
        const postojeciId = Number(red.dataset.id);

        let id;

        // Ako je postojeci ID validan i nije vec iskoristen,
        // zadrzavamo identifikator koji je generisao backend
        if (
            Number.isSafeInteger(postojeciId) &&
            postojeciId > 0 &&
            !iskoristeniId.has(postojeciId)
        ) {

            id = postojeciId;

        } else {

            // Podrska za Spiralu 2 i tabele bez definisanih ID-eva
            // Trazimo prvi slobodan identifikator
            while (
                rezervisaniId.has(sljedeciId) ||
                iskoristeniId.has(sljedeciId)
            ) {

                sljedeciId++;
            }

            id = sljedeciId;
        }

        // Evidentiramo da je identifikator sada iskoristen
        iskoristeniId.add(id);

        // Odrzavamo lokalni brojac zbog kompatibilnosti sa Spiralom 2
        sljedeciId = Math.max(sljedeciId, id + 1);

        // Sinhronizujemo identifikator HTML reda i internog objekta
        red.dataset.id = id;

        mjerenja.push({
            id,
            energent,
            kolicina,
            datum,
            incident
        });
    }
}

    // Učitavanje početnih mjerenja prilikom kreiranja modula
    ucitajPocetnaMjerenja();

    // 14. Javne metode
    return {

        // Vraća mjerenja uz opcionalno filtriranje
        dajMjerenja(filter = {}) {
            filter = filter || {};

            const odDatuma = filter.odDatuma
                ? new Date(filter.odDatuma).getTime()
                : null;

            const doDatuma = filter.doDatuma
                ? new Date(filter.doDatuma).getTime()
                : null;

            // Neispravni datumi filtera
            if (
                (odDatuma !== null && !Number.isFinite(odDatuma)) ||
                (doDatuma !== null && !Number.isFinite(doDatuma))
            ) {
                return [];
            }

            return mjerenja
                .filter(mjerenje => {

                    if (
                        filter.energent &&
                        mjerenje.energent !==
                        String(filter.energent).trim().toLowerCase()
                    ) {
                        return false;
                    }

                    if (
                        odDatuma !== null &&
                        mjerenje.datum.getTime() < odDatuma
                    ) {
                        return false;
                    }

                    if (
                        doDatuma !== null &&
                        mjerenje.datum.getTime() > doDatuma
                    ) {
                        return false;
                    }

                    if (
                        filter.samoIncidenti === true &&
                        !mjerenje.incident
                    ) {
                        return false;
                    }

                    return true;
                })
                .map(mjerenje => ({
                    ...mjerenje,
                    datum: new Date(mjerenje.datum.getTime())
                }));
        },

        // Dodavanje novog mjerenja
            // Dodavanje novog mjerenja
dodajMjerenje(obj, serverskiId = undefined) {

    const rezultat = validirajMjerenje(obj);

    if (!rezultat.uspjesno) {

        return {
            uspjesno: false,
            greske: rezultat.greske
        };
    }


    const tbody = tabelaRef.tBodies[0];

    if (!tbody) {

        return {
            uspjesno: false,
            greske: [{
                polje: "tabela",
                poruka: "Tabela nema tbody element."
            }]
        };
    }


    // Ako server nije proslijedio ID,
    // koristimo originalnu logiku Spirale 2
    const id = serverskiId === undefined
        ? sljedeciId
        : serverskiId;


    // Provjera validnosti identifikatora
    if (!Number.isSafeInteger(id) || id <= 0) {

        return {
            uspjesno: false,
            greske: [{
                polje: "id",
                poruka: "Identifikator mora biti pozitivan cijeli broj."
            }]
        };
    }


    // Provjera da mjerenje sa istim ID-em ne postoji
    if (mjerenja.some(mjerenje => mjerenje.id === id)) {

        return {
            uspjesno: false,
            greske: [{
                polje: "id",
                poruka: "Mjerenje sa ovim identifikatorom vec postoji."
            }]
        };
    }


    const novoMjerenje = {

        id,

        ...rezultat.mjerenje
    };


    try {

        const red = kreirajRed(novoMjerenje);

        tbody.appendChild(red);

    } catch (greska) {

        return {
            uspjesno: false,
            greske: [{
                polje: "tabela",
                poruka: "Novi red nije moguce dodati u tabelu."
            }]
        };
    }


    // Interni niz mijenjamo tek nakon uspjesnog kreiranja reda
    mjerenja.push(novoMjerenje);


    // Odrzavanje kompatibilnosti sa lokalnim ID-evima
    sljedeciId = Math.max(
        sljedeciId,
        id + 1
    );


    return {
        uspjesno: true,
        greske: []
    };
},

        // Uklanjanje mjerenja
        ukloniMjerenje(id) {
            const numerickiId = Number(id);

            const indeks = mjerenja.findIndex(
                mjerenje => mjerenje.id === numerickiId
            );

            if (indeks === -1) {
                return false;
            }

            const red = tabelaRef.querySelector(
                `tbody tr[data-id="${numerickiId}"]`
            );

            if (red) {
                red.remove();
            }

            mjerenja.splice(indeks, 1);

            return true;
        },

        // Ažuriranje postojećeg mjerenja
        azurirajMjerenje(id, izmjene) {
            const numerickiId = Number(id);

            const indeks = mjerenja.findIndex(
                mjerenje => mjerenje.id === numerickiId
            );

            if (indeks === -1) {
                return {
                    uspjesno: false,
                    greske: [{
                        polje: "id",
                        poruka: "Mjerenje ne postoji."
                    }]
                };
            }

            if (
                !izmjene ||
                typeof izmjene !== "object" ||
                Array.isArray(izmjene)
            ) {
                return {
                    uspjesno: false,
                    greske: [{
                        polje: "izmjene",
                        poruka: "Izmjene moraju biti objekat."
                    }]
                };
            }

            const staroMjerenje = mjerenja[indeks];

            // Pravimo kandidata za novo stanje
            const kandidat = {
                ...staroMjerenje,
                ...izmjene,
                id: staroMjerenje.id
            };

            const rezultat = validirajMjerenje(kandidat);

            if (!rezultat.uspjesno) {
                return {
                    uspjesno: false,
                    greske: rezultat.greske
                };
            }

            const red = tabelaRef.querySelector(
                `tbody tr[data-id="${numerickiId}"]`
            );

            if (!red) {
                return {
                    uspjesno: false,
                    greske: [{
                        polje: "tabela",
                        poruka: "HTML red mjerenja nije pronađen."
                    }]
                };
            }

            const novoMjerenje = {
                id: staroMjerenje.id,
                ...rezultat.mjerenje
            };

            try {
                popuniRed(red, novoMjerenje);
            } catch (greska) {
                return {
                    uspjesno: false,
                    greske: [{
                        polje: "tabela",
                        poruka: "HTML red mjerenja nije moguće ažurirati."
                    }]
                };
            }

            // Interno stanje mijenjamo nakon uspješnog ažuriranja reda
            mjerenja[indeks] = novoMjerenje;

            return {
                uspjesno: true,
                greske: []
            };
        },

        // Vraća ukupan broj mjerenja
        brojMjerenja() {
            return mjerenja.length;
        },

    
        dajUkupnuEmisiju(filter = {}) {
            
            // 1. Dohvatamo mjerenja koja zadovoljavaju filter
            const filtriranaMjerenja = this.dajMjerenja(filter);

            // 2. Početna ukupna emisija
            let ukupnaEmisija = 0;

            // 3. Prolazimo kroz sva filtrirana mjerenja
            for (const mjerenje of filtriranaMjerenja) {

                // 4. Računamo emisiju za trenutno mjerenje
                const emisija =
                    mjerenje.kolicina * faktoriEmisije[mjerenje.energent];

                // 5. Dodajemo emisiju ukupnom zbiru
                ukupnaEmisija += emisija;
            }

            // 6. Zaokružujemo rezultat na dvije decimale
            return Number(ukupnaEmisija.toFixed(2));
        },

        dajStatistikuPoEnergentu() {
            const statistika = {};

            const mjerenja = this.dajMjerenja();

            for (const mjerenje of mjerenja) {
                const energent = mjerenje.energent;
                const kolicina = mjerenje.kolicina;

             // Ako energent još ne postoji u objektu, inicijalizujemo ga
             if (!statistika[energent]) {
                    statistika[energent] = {
                        broj: 0,
                        ukupno: 0,
                        prosjek: 0,
                        min: Infinity,
                        max: -Infinity
                    };
                }

                const podaci = statistika[energent];

                podaci.broj++;
                podaci.ukupno += kolicina;

                if (kolicina < podaci.min) {
                    podaci.min = kolicina;
                }

                if (kolicina > podaci.max) {
                    podaci.max = kolicina;
                }
            }

        // Nakon prolaska kroz sva mjerenja računamo prosjek
        for (const energent in statistika) {
            const podaci = statistika[energent];

            podaci.prosjek = podaci.ukupno / podaci.broj;

            podaci.ukupno = Number(podaci.ukupno.toFixed(2));
            podaci.prosjek = Number(podaci.prosjek.toFixed(2));
        }

    return statistika;
    },
    prosjecnaPotrosnja(energent, period) {
        const danas = new Date();
        const pocetniDatum = new Date(danas);
        pocetniDatum.setHours(0, 0, 0, 0);
        let krajPerioda;

        switch (period) {
            case "sedmica": {
                // getDay() vraća 0 za nedjelju; sedmica počinje ponedjeljkom.
                const danOdPonedjeljka = (pocetniDatum.getDay() + 6) % 7;
                pocetniDatum.setDate(pocetniDatum.getDate() - danOdPonedjeljka);
                krajPerioda = new Date(pocetniDatum);
                krajPerioda.setDate(krajPerioda.getDate() + 7);
                break;
            }
            case "mjesec":
                pocetniDatum.setDate(1);
                krajPerioda = new Date(pocetniDatum);
                krajPerioda.setMonth(krajPerioda.getMonth() + 1);
                break;
            case "godina":
                pocetniDatum.setMonth(0, 1);
                krajPerioda = new Date(pocetniDatum);
                krajPerioda.setFullYear(krajPerioda.getFullYear() + 1);
                break;
            default:
                return 0;
        }

        // Gornja granica je početak narednog perioda i nije uključena.
        const filtriranaMjerenja = this.dajMjerenja({ energent }).filter(mjerenje =>
            mjerenje.datum >= pocetniDatum && mjerenje.datum < krajPerioda
        );

        if (filtriranaMjerenja.length === 0) return 0;

        const ukupnaPotrosnja = filtriranaMjerenja.reduce(
            (zbir, mjerenje) => zbir + mjerenje.kolicina, 0
        );
        return Number((ukupnaPotrosnja / filtriranaMjerenja.length).toFixed(2));
    },
    detektujAnomalije() {
        
        const anomalije = [];
        const mjerenja = this.dajMjerenja();

        // Računamo prosječnu potrošnju za svaki energent
        const statistika = this.dajStatistikuPoEnergentu();

        for (const mjerenje of mjerenja) {
            let razlog = null;

            // Prioritet 1: incident
            if (mjerenje.incident === true) {
                razlog = "incident";
            }

            // Prioritet 2: visoka potrošnja
            else if (
                statistika[mjerenje.energent] &&
                mjerenje.kolicina > 3 * statistika[mjerenje.energent].prosjek
            ) {
            razlog = "visoka_potrosnja";
            }

            // Prioritet 3: negativna potrošnja
            else if (mjerenje.kolicina < 0) {
                razlog = "negativna_potrosnja";
            }

            // Ako je pronađena anomalija, dodajemo je u niz
            if (razlog !== null) {
                anomalije.push({
                    id: mjerenje.id,
                    razlog: razlog
            });
            }
        }

        return anomalije;
    },

    generisiIzvjestaj(format) {
        const mjerenja = this.dajMjerenja();

        // JSON format
        if (format === "json") {
            return JSON.stringify(mjerenja, null, 2);
        }

        // CSV format
        if (format === "csv") {
            const zaglavlje = [
                "id",
                "energent",
                "kolicina",
                "datum",
                "incident"
            ];

            const redovi = mjerenja.map(mjerenje => {
                return [
                    mjerenje.id,
                    mjerenje.energent,
                    mjerenje.kolicina,
                    formatirajDatum(mjerenje.datum).iso,
                    mjerenje.incident
                ];
            });

            // Spajanje vrijednosti u CSV format uz pravilno escapovanje
            const escapuj = vrijednost => {
                const tekst = String(vrijednost);

                if (/[",\n\r]/.test(tekst)) {
                    return `"${tekst.replace(/"/g, '""')}"`;
                }

                return tekst;
            };

            return [
                zaglavlje,
                ...redovi
            ]
                .map(red => red.map(escapuj).join(","))
                .join("\n");
        }

        // Nepoznat format
        return "";
    },

    sortirajMjerenja(kljuc, smjer) {
        const dozvoljeniKljuc = [
            "energent",
            "kolicina",
            "datum",
            "incident"
        ];

        // Provjera parametara
        if (!dozvoljeniKljuc.includes(kljuc)) {
            return [];
        }

        if (smjer !== "asc" && smjer !== "desc") {
            return [];
        }

        // Pravljenje kopije niza
            const sortiranaMjerenja = this.dajMjerenja().map(
                (mjerenje, indeks) => ({ mjerenje, indeks })
            );

        // Stabilno sortiranje
            sortiranaMjerenja.sort((a, b) => {
            let rezultat = 0;

            if (kljuc === "energent") {
                    rezultat = a.mjerenje.energent.localeCompare(b.mjerenje.energent);
            }
            else if (kljuc === "kolicina") {
                    rezultat = a.mjerenje.kolicina - b.mjerenje.kolicina;
            }
            else if (kljuc === "datum") {
                    rezultat = a.mjerenje.datum - b.mjerenje.datum;
            }
            else if (kljuc === "incident") {
                    rezultat = Number(a.mjerenje.incident) - Number(b.mjerenje.incident);
            }

                if (rezultat === 0) {
                    return a.indeks - b.indeks;
                }

                return smjer === "asc" ? rezultat : -rezultat;
        });

            return sortiranaMjerenja.map(({ mjerenje }) => mjerenje);
    },

    grupisiPoDanu() {
            
        const mjerenja = this.dajMjerenja();
        const grupe = {};

            for (const mjerenje of mjerenja) {
                const datum = mjerenje.datum;

                // Formiranje datuma u formatu YYYY-MM-DD
                const kljuc =
                    datum.getFullYear() + "-" +
                        String(datum.getMonth() + 1).padStart(2, "0") + "-" +
                        String(datum.getDate()).padStart(2, "0");

                    // Ako datum još ne postoji, kreiramo novi niz
                if (!grupe[kljuc]) {
                    grupe[kljuc] = [];
                }

                // Dodajemo mjerenje u odgovarajuću grupu
                grupe[kljuc].push(mjerenje);
            }

            // Sortiranje datuma rastućim redoslijedom
            const sortiraniDatumi = Object.keys(grupe).sort();

            const rezultat = {};

            for (const datum of sortiraniDatumi) {
                rezultat[datum] = grupe[datum];
            }

            return rezultat;
        },


        detektujSezonalnost(energent) {
            // Uzimamo samo mjerenja traženog energenta
            const filtriranaMjerenja = this.dajMjerenja({
                energent: energent
            });

            // Ako nema mjerenja, vraćamo null
            if (filtriranaMjerenja.length === 0) {
                return null;
            }

            // Niz od 12 objekata za praćenje mjesečne potrošnje
            const mjeseci = Array.from({ length: 12 }, () => ({
                ukupno: 0,
                broj: 0
            }));

            // Grupisanje mjerenja prema kalendarskom mjesecu
            for (const mjerenje of filtriranaMjerenja) {
                const indeksMjeseca = mjerenje.datum.getMonth();

                mjeseci[indeksMjeseca].ukupno += mjerenje.kolicina;
                mjeseci[indeksMjeseca].broj++;
            }

            let najboljiMjesec = null;
            let najveciProsjek = -Infinity;

            // Pronalazak mjeseca sa najvećim prosjekom
            for (let i = 0; i < mjeseci.length; i++) {
                const podaci = mjeseci[i];

                // Preskačemo mjesece bez mjerenja
                if (podaci.broj === 0) {
                    continue;
                }

                const prosjek = podaci.ukupno / podaci.broj;

                if (prosjek > najveciProsjek) {
                    najveciProsjek = prosjek;
                    najboljiMjesec = i + 1;
                }
            }

            return {
                mjesec: najboljiMjesec,
                prosjek: Number(najveciProsjek.toFixed(2))
            };
        },
    };
}
