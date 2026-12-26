const ENERGENTI = ["struja", "voda", "plin"];

function normalizujEnergent(energent) {

    if (typeof energent !== "string"){
        return "";
    }

    return energent.trim().toLowerCase();
}

function parsirajKolicinu(vrijednost) {

    if(
        typeof vrijednost !== "string" &&
        typeof vrijednost !== "number"
    ){
        return null;
    }

    const tekst = String(vrijednost).trim();

    if(!/^\d+([.,]\d{1,2})?$/.test(tekst)){
        return null;
    }

    const broj = Number(tekst.replace(",", "."));

    if(
        !Number.isFinite(broj) ||
        broj <= 0 ||
        !Number.isSafeInteger(Math.round(broj*100)) 
    ){
        return null;
    }

    return broj;
}

function validanIsoDatum(datum) {

    if(
        typeof datum !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(datum)
    ){
        return false;
    }

    const datumObj = new Date(
        `${datum}T00:00:00.00Z`
    );

    if(!Number.isFinite(datumObj.getTime())) {
        return false;
    }

    return datumObj.toISOString().slice(0, 10) === datum;
}

function validirajMjerenje(obj) {

    const greske = [];

    if(
        !obj || 
        typeof obj !== "object" ||
        Array.isArray(obj)
    ) {
        return{
            uspjesno: false,
            greske: [{
                polje: "obj",
                poruka: "Morate proslijediti objekat mjerenja."
            }]
        };
    }

    const energent = normalizujEnergent(obj.energent);

    if(!ENERGENTI.includes(energent)){
        greske.push({
            polje: "energent",
            poruka: "energent mora biti struja. plin ili voda."
        });
    }

    const kolicina = parsirajKolicinu(obj.kolicina);

    if(kolicina === null){
        greske.push({
            polje: "kolicina",
            poruka: "Količina mora biti pozitivan broj sa najviše dvije decimale."
        });
    }

    if(!validanIsoDatum(obj.datum)){
        greske.push({
            polje: "datum",
            poruka: "Datum mora biti validan i u formatu YYYY-MM-DD."
        });
    }else if (
        Number(obj.datum.slice(0, 4)) !== new Date().getFullYear()
    ){
        greske.push({
            polje: "datum",
            poruka: "Datum mora biti unutar tekuće kalendarske godine."
        });
    }

    if(typeof obj.incident !== "boolean") {
        greske.push({
            polje: "incident",
            poruka: "Incident mora biti true ili false."
        });
    }

    if(greske.length > 0) {
        return {
            uspjesno: false,
            greske
        };
    }

    return {
        uspjesno: true,
        greske: [],
        mjerenje: {
            energent,
            kolicina,
            datum: obj.datum,
            incident: obj.incident
        }
    };
}

module.exports = {
    validirajMjerenje
};