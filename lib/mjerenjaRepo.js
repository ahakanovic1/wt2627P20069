const fs = require("node:fs/promises");//asinhrono R/W/E datoteka
const path = require("node:path");//Konstrukcija ispravnih putanja na razlicitim OS
const {randomUUID} = require("node:crypto");//generisanje jedinstvenog naziva privremene datoteke

//odredjivanje putanje do mjerenja, naravno path objekat se prilagodjava OS
const putanja = path.join(
    __dirname,//lib
    "..",//vracamo se u nadredjeni direktorij
    "data",//pronalazimo data
    "mjerenja.json"
);

//na pocetku ne postoji ni jedan posao koji cekamo
let redUpisa = Promise.resolve();//BITNO ZA RED OPERACIJA
/*Iako JavaScript izvršava naš kod na jednoj glavnoj niti, asinhrone operacije omogućavaju preplitanje različitih zahtjeva. */

//posto raidmo sa eksternim datotekama async
async function dajMjerenja(){

    const sadrzaj = await fs.readFile(putanja, "utf8");
    const mjerenja = JSON.parse(sadrzaj);//pretvaranje u javascript niz objekata posto je redFile vratio String

    //Provjera da smo zapravo dobili niz mjerenja kako je to i organizovano u mjerenja.json
    if(!Array.isArray(mjerenja)) {
        throw new Error("Datoteka mora sadrzavati niz mjerenja.");
    }

    return mjerenja;
}

async function atomskiUpisi(mjerenja) {

    //uzmemo putanju do mjerenja.json ali generisemo neki novi naziv
    const privremenaPutanja = 
            `${putanja}.${randomUUID()}.tmp`;


    const sadrzaj = JSON.stringify(mjerenja, null, 4);//radi suprotno od parse odnosno JSON_> String

    try{

        await fs.writeFile(
            privremenaPutanja,
            sadrzaj,
            "utf8"
        );

        await fs.rename(privremenaPutanja, putanja);

    }catch(greska) {

        //ako se desila greska zelimo ukloniti nosvostvorenu datoteku
        await fs.rm(privremenaPutanja, {
            force: true
        }).catch(() => {});

        throw greska;
    }
}

//Osigurava serijsko izvrsavanje operacija svaka 
//nova operacija ceka zavrsetak prethodne
function izvrsiSerijski(operacija) {
    
    const posao = redUpisa.then(operacija);

    //Red nastavlja funkcionalnosti i nakon neuspjesnje operacije
    redUpisa = posao.catch(() => {});

    return posao;
}

//ona prima funckiju kao argument i onda se nad mjerenjima koja preuzme poziva ta funkcija izmjena(mjerenja)(POST)
//nakon uspjesnog atomskog upisa izvrsava dodatnu operaciju nakonUpisa(PUT/DELETE)
function izmijeniMjerenja(izmjena, nakonUpisa = ()=>{}) {

    //sprecavamo racecondition
    //Svaka nova operacija ceka zavrsetak prethodne
    return izvrsiSerijski(async ()=> {
        
        const mjerenja = await dajMjerenja();

        const rezultat = await izmjena(mjerenja);

        //cekaj dok ne vrsi ovo ostalo
        await atomskiUpisi(mjerenja);

        //IZVRSAVA SE ISKLJUCIVO NAKON USPJESNOG UPISA U DATOTEKU
        await nakonUpisa(rezultat);//potrbno nakon upisa da oslobodimo zaklcjucavanje

        return rezultat
    });
}

//izvozimo javen metode iz modula, dok upisiAtomski ostaje Enkapisulirano u ovoj skripti
module.exports = {
    dajMjerenja,
    izmijeniMjerenja,
    izvrsiSerijski
};