// Faktori emisije definisani postavkom Spirale 3.
const faktoriEmisije = {
    struja: 0.5,
    plin: 2.0,
    voda: 0.001
};


// Oznake mjernih jedinica.
const jedinice = {
    struja: "kWh",
    plin: "m³",
    voda: "m³"
};


const naziviEnergenata = {
    struja: "Struja",
    plin: "Plin",
    voda: "Voda"
};


// Formatiranje broja za prikaz.
function formatirajBroj(broj) {

    if (broj === null || broj === undefined) {
        return "—";
    }

    if (typeof broj === "string" && broj.trim() !== "") {
        broj = Number(broj.trim().replace(",", "."));
    }

    if (!Number.isFinite(broj)) {
        return "—";
    }

    return broj.toFixed(2).replace(".", ",");
}


// ISO datum pretvaramo u format za prikaz.
function formatirajDatum(datum) {

    const [godina, mjesec, dan] = datum.split("-");

    return `${dan}.${mjesec}.${godina}.`;
}


// Izračunavanje emisije pojedinačnog mjerenja.
function izracunajEmisiju(mjerenje) {

    return mjerenje.kolicina *
        faktoriEmisije[mjerenje.energent];
}


// Izračunavanje ukupne CO2 emisije.
function dajUkupnuEmisiju(mjerenja) {

    const ukupno = mjerenja.reduce((suma, mjerenje) => {

        return suma + izracunajEmisiju(mjerenje);

    }, 0);

    return Number(ukupno.toFixed(2));
}


// Statistika za svaki energent.
function dajStatistikuPoEnergentu(mjerenja) {

    const statistika = {};

    for (const energent of Object.keys(faktoriEmisije)) {

        const grupa = mjerenja.filter(
            mjerenje => mjerenje.energent === energent
        );

        const broj = grupa.length;

        let ukupno = 0;
        let min = null;
        let max = null;


        for (const mjerenje of grupa) {

            const kolicina = mjerenje.kolicina;

            ukupno += kolicina;

            if (min === null || kolicina < min) {
                min = kolicina;
            }

            if (max === null || kolicina > max) {
                max = kolicina;
            }
        }


        statistika[energent] = {
            broj,
            ukupno,
            prosjek: broj > 0 ? ukupno / broj : null,
            min,
            max
        };
    }

    return statistika;
}


// Sortiranje od najnovijeg ka najstarijem mjerenju.
function sortirajMjerenja(mjerenja) {

    return [...mjerenja].sort((a, b) =>
        b.datum.localeCompare(a.datum)
    );
}


// Detekcija incidenata i visoke potrošnje.
function detektujAnomalije(mjerenja, statistika) {

    const anomalije = [];

    for (const mjerenje of mjerenja) {

        const prosjek =
            statistika[mjerenje.energent].prosjek;

        let razlog = null;


        // Incident ima prioritet kao u Spirali 2.
        if (mjerenje.incident === true) {

            razlog = "incident";

        } else if (
            prosjek !== null &&
            mjerenje.kolicina > 3 * prosjek
        ) {

            razlog = "visoka_potrosnja";
        }


        if (razlog !== null) {

            anomalije.push({
                ...mjerenje,
                razlog
            });
        }
    }

    return anomalije;
}


// Objedinjavanje svih podataka potrebnih izvještaju.
function generisiIzvjestaj(mjerenja) {

    const statistika =
        dajStatistikuPoEnergentu(mjerenja);

    const sortiranaMjerenja =
        sortirajMjerenja(mjerenja);

    return {

        ukupnaEmisija: dajUkupnuEmisiju(mjerenja),

        statistika,

        brojIncidenata: mjerenja.filter(
            mjerenje => mjerenje.incident === true
        ).length,

        mjerenja: sortiranaMjerenja,

        anomalije: detektujAnomalije(
            sortiranaMjerenja,
            statistika
        )
    };
}


module.exports = {
    jedinice,
    naziviEnergenata,
    formatirajBroj,
    formatirajDatum,
    izracunajEmisiju,
    generisiIzvjestaj
};