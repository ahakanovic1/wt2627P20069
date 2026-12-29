const express = require("express");
const path = require("node:path");

const {
    dajMjerenja,
    izmijeniMjerenja,
    izvrsiSerijski
} = require("./lib/mjerenjaRepo");

const {
    validirajMjerenje
} = require("./lib/validacija");

const {
    jeVlasnik,
    zakljucajMjerenje,
    otkljucajMjerenje
} = require("./lib/zakljucavanja");

const {
    jedinice,
    naziviEnergenata,
    formatirajBroj,
    formatirajDatum,
    izracunajEmisiju,
    generisiIzvjestaj
}=require("./lib/analitika")

const app = express();
const PORT = 3000;
//SERVER NIKADA NE TREBA PRETPOSTAVITI DA SU PRIMLJENI PODACI ISPRAVNI VEC TREBA RADITI NJIHOVU VALIDACIJU
//omogucava expressu da cita JSON tijela zahtjeva
app.use(express.json());

app.set("view engine", "pug");
app.set("views", path.join(__dirname, "views"));

//posluzivanje javnih datoteka
app.use("/css",express.static(path.join(__dirname,"css")));
app.use("/js", express.static(path.join(__dirname,"js")));
app.use("/slike",express.static(path.join(__dirname,"slike")));

//VLASTITI TIP GRESKE, realizujemo neocekivane 
//serverkse greske poput nemogucnosti upisa na disk
class ApiGreska extends Error {

    constructor(status, odgovor) {
        super(odgovor.message || "Neispravan zahtjev.");

        this.status = status;
        this.odgovor = odgovor;
    }
}

//TESTNA RUTA
app.get("/provjera", (req,res) =>{
    res.status(200).json({
        message: "EcoTrack backend radi!"
    });
});

//GET - Dohvatanje svih mjerenja uz opcione filtere
//ne moramo naglasavati da ide query dio vec to uzimamo iz request dijela
//ne stalvjamo u url
app.get("/api/mjerenja", async (req, res, next) => {

    try{
        let mjerenja = await dajMjerenja();

        //uhvatimo dodatne filtere iz request query
        const {
            energent,
            odDatuma,
            doDatuma,
            samoIncidenti
        } = req.query;

        if(typeof energent === "string" && energent.trim()){

            mjerenja = mjerenja.filter(mjerenje => 
                        mjerenje.energent === energent.trim().toLowerCase()
                        );
        }

        if (typeof odDatuma === "string" && odDatuma) {
            
            mjerenja = mjerenja.filter(mjerenje => 
                mjerenje.datum >= odDatuma
            );
        }

        if(typeof doDatuma === "string" && doDatuma){
            mjerenja = mjerenja.filter(mjerenje =>
                mjerenje.datum<= doDatuma
            );
        }

        if(
            samoIncidenti === "true" ||
            samoIncidenti === "1"
        ) {
            mjerenja = mjerenja.filter(mjerenje =>
                mjerenje.incident === true
            );
        }

        res.status(200).json({mjerenja});

    }catch(greska) {

        next(greska);
    }
});

//GET - dohvatanje jednog mjerenja prema ID-u
app.get("/api/mjerenja/:id", async(req, res, next) =>{

    try{

        const id = Number(req.params.id);

        const mjerenja = await dajMjerenja();

        const mjerenje = /^\d+$/.test(req.params.id) && 
            Number.isSafeInteger(id)
            ? mjerenja.find(mjerenje => mjerenje.id === id)
            : undefined;

        if(!mjerenje){
            
            return res.status(404).json({
                message: "Mjerenje ne postoji!"
            });
        }

        res.status(200).json({ mjerenje });
    }catch(greska){

        next(greska);
    }
});

//POST - Dodavanje novog mjerenja
app.post("/api/mjerenja", async(req, res, next) => {

    try {
        const validacija = validirajMjerenje(req.body);//uzmemo kompletan body jer je to mjerenje koje smo poslali
        
        if(!validacija.uspjesno) {

            return res.status(400).json({
                greske: validacija.greske
            });
        }

        const novoMjerenje = await izmijeniMjerenja(mjerenja => {

            //reduce za prazan niz vraca nula pa maxId postaje 1
            //ne koristimo mjerenja.length jer nakon brisanaj elemenata mozemo dobiti niz od 5 elmeenata ciji 5 elment ima indeks 7 jer je prije bilo 7 elememnata u nizu
            const maxId = mjerenja.reduce((max, mjerenje) =>
                Math.max(max, mjerenje.id), 0
            );

            const novoMjerenje = {
                id: maxId + 1,
                ...validacija.mjerenje
            };

            mjerenja.push(novoMjerenje);

            return novoMjerenje;
        });

        res.status(200).json({
            id: novoMjerenje.id,
            mjerenje: novoMjerenje
        });
    }catch(greska){
        
        next(greska);
    }
});

//Ova metoda sprecava dupliranej kod procesa preuzimanja i validaciej mjerenja i korisnika
function procitajIdentifikatore(req) {

    const id = Number(req.params.id);
    const userId = req.body?.userId;

    if(
        !/^\d+$/.test(req.params.id) ||
        !Number.isSafeInteger(id) ||
        id <= 0
    ){
        throw new ApiGreska(404, {
            message: "Mjerenje ne postoji!"
        });
    }

    if(!Number.isSafeInteger(userId)){

        throw new ApiGreska(400, {
            greske: [{
                polje: "userId",
                poruka: "userId mora biti cijeli broj."
            }]
        });
    }

    return {
        id,
        userId
    };
}

//Zajednicka obrada zahtjeva za zakljucavanje i otkljucavanje.
async function obradiLock(req, res, next, zakljucavanje) {

    try{

        // Preuzimanje i validacija identifikatora.
        const { id, userId } = procitajIdentifikatore(req);

        //Operacije zaključavanja prolaze kroz zajednički red
        const rezultat = await izvrsiSerijski(async() => {

            const mjerenja = await dajMjerenja();

            //Provjeravamo postoji li trazeno mjerenje
            const postoji = mjerenja.some(mjerenje => 
                mjerenje.id === id
            );

            if(!postoji){

                return {
                    status: 404,
                    message: "Mjerenje ne postoji!"
                };
            }

            //POST zahtjev - zakljucavanje mjerenja IZMIJENI
            if(zakljucavanje) {

                const uspjesno = zakljucajMjerenje(id, userId);

                if(!uspjesno){

                    return{
                        status: 409,
                        message: "Mjerenje je vec zakljucano"
                    };
                }

                return{
                    status: 200,
                    message: "Mjerenje je uspjesno zakljucano"
                };
            }

            //DELETE zahtjev - otkljucavanej mjerenja SUBMIT PROMJENE
            const uspjesno = otkljucajMjerenje(id, userId);

            if(!uspjesno){

                return{
                    status: 403,
                    message: "Niste vlasnik zakljucavanja"
                };
            }

            return{
                status: 200,
                message: "Mjerenje je uspjesno otkljucano"
            };

        });

        //ovo vracamo tek nakon zavrsetka funckije izvrsiSerijski
        return res.status(rezultat.status).json({
            message: rezultat.message
        });

    }catch (greska){

        next(greska);
    }
}

// Pronalazi mjerenje i provjerava vlasnistvo zakljucavanja
function pronadjiZakljucanoMjerenje(mjerenja, id, userId){

    const indeks = mjerenja.findIndex(mjerenje =>
        mjerenje.id === id
    );

    //find vraca indeks na kojems e nalazi ili -1 suprotno
    if(indeks === -1) {

        throw new ApiGreska(404, {
            message: "Mjerenje ne postoji!"
        });
    }

    //ako nije vlasnik mjerenja ovaj korisnik a mjerenje je zakljucano
    if(!jeVlasnik(id, userId)) {

        throw new ApiGreska(409, {
            message: "mjerenje nije zakljucano od strane ovog korisnika!"
        });
    }

    return indeks;
}

//POST - Zakljucavanje mjerenja
app.post("/api/mjerenja/:id/lock", (req, res, next) => {

    return obradiLock(req, res, next, true);
});

//DELETE - otkljucavanje mjerenja, brisemo zakljucavanje iz RAM
app.delete("/api/mjerenja/:id/lock", (req, res, next) => {

    return obradiLock(req, res, next, false);
});

//PUT - Ažuriranje postojećeg mjerenja.
app.put("/api/mjerenja/:id", async(req, res, next) => {

    try{

        const {id, userId} = procitajIdentifikatore(req);

        const izmjene = req.body?.izmjene;

        await izmijeniMjerenja(
            mjerenja => {
                //provjerava postojanje indeksa i vlasnistva
                const indeks = pronadjiZakljucanoMjerenje(
                    mjerenja,
                    id,
                    userId
                );

                //izmjene moraju biti objekat
                if(
                    !izmjene ||
                    typeof izmjene !== "object" ||
                    Array.isArray(izmjene)
                ){

                    throw new ApiGreska(400, {
                        greske: [{
                            polje: "izmjene",
                            poruka: "Izmjene moraju biti objekat."
                        }]
                    });
                }

                //kombinujemo postojece mjerenje i nove vriejdnosti mjerenja koja se nalaze u izmjene objektu
                const kandidat = {
                    ...mjerenja[indeks],
                    ...izmjene
                };

                //Validiramo kompletno mjerenje nakon izmjena
                const validacija = validirajMjerenje(kandidat);

                if(!validacija.uspjesno) {

                    throw new ApiGreska(400, {
                        greske: validacija.greske
                    });
                }

                // azuriamo mjerenje uz ocuvanje originalnog ID-a
                mjerenja[indeks] = {
                    id,
                    ...validacija.mjerenje
                };
            },
            //sljedeca funkciaj koju saljemo izmijeni Mjerenja samo za PUT/POST

            () => {
                otkljucajMjerenje(id, userId)
            }
        );

        res.status(200).json({
            message: "Mjerenje je uspjesno azurirano!"
        });
    }catch(greska){

        next(greska);
    }
    
});

//DELETE - Brisanje postojeceg mjerenja
app.delete("/api/mjerenja/:id", async (req, res, next) => {

    try {

        const { id, userId} = procitajIdentifikatore(req);

        await izmijeniMjerenja(

            mjerenja => {

                //Provjera postojanja i vlasnistva zakljucavanja
                const indeks = pronadjiZakljucanoMjerenje(
                    mjerenja,
                    id,
                    userId
                );

                //Uklanjanje jednog mejrenja iz niza
                mjerenja.splice(indeks, 1);
            },

            //Nakon upsjesnog upisa oslobadamo zakljucavanje
            () => {
                otkljucajMjerenje(id, userId);
            }
        );

        res.status(200).json({
            message: "Mjerenje je uspjesno obrisano!"
        });

    }catch(greska){

        next(greska);
    }
});

//GET-zahtjev odmah renderuje glavnu stranicu index.pug
app.get("/", async(req, res, next) => {

    try{

        const mjerenja = await dajMjerenja();

        res.render("index", {

            naslovStranice: "EcoTrack",

            stranica: "pocetna",

            godina: new Date().getFullYear(),

            mjerenja,

            jedinice,

            naziviEnergenata,

            formatirajBroj,

            formatirajDatum,

            izracunajEmisiju
        });
    }catch(greska){

        next(greska);
    }
});

//GET - Serverski generisan statisticki izvjestaj
app.get("/izvjestaj", async (req, res, next) => {

    try{

        const mjerenja = await dajMjerenja();

        const izvjestaj = generisiIzvjestaj(mjerenja);

        res.render("izvjestaj", {

            naslovStranice: "EcoTrack - Izvještaj",

            stranica: "izvjestaj",

            izvjestaj,

            jedinice,

            naziviEnergenata,

            formatirajBroj,

            formatirajDatum,

            izracunajEmisiju
        });
    }catch(greska){

        next(greska);
    }
});

// Obrada serverskih gresaka, mjesto na koje prelazimo
// pozivom next(greska), pri cemu se preskace obicni middleware
app.use((greska, req, res, next) => {

    // Expressu prepustamo obradu ako je odgovor vec zapocet
    if (res.headersSent) {
        return next(greska);
    }

    // Neispravan JSON u tijelu HTTP zahtjeva
    if (
        greska.type === "entity.parse.failed" ||
        (
            greska instanceof SyntaxError &&
            (greska.status === 400 || greska.statusCode === 400)
        )
    ) {

        return res.status(400).json({
            greske: [{
                polje: "obj",
                poruka: "Neispravan JSON zahtjev."
            }]
        });
    }

    // Ocekivane API greske
    if (greska instanceof ApiGreska) {

        return res.status(greska.status).json(
            greska.odgovor
        );
    }

    // Neocekivane serverske greske
    console.error(greska);

    return res.status(500).json({
        message: "Doslo je do greske na serveru!"
    });
});


app.listen(PORT, () => {
    console.log(`Ecotrack server: http://localhost:${PORT}`);
});

//VAZNO !!!
/*
req.query za citanje opcionih filtera, oni nisu vidljivi u definiciji URL kod get metode
req.params.id vraca najcesce id koji smo poslalai u url i on je i vidljiv kod specifikacije URL :id dinamicki parametar rute
req.body odnosi se na tijelo koje je poslano putem POSTMAN ili HTML putem

Status	    Značenje u EcoTracku
200     Uspješno zaključavanje ili otključavanje
400	    Neispravan identifikator korisnika
403	    Korisnik nije vlasnik zaključavanja
404	    Mjerenje ne postoji
409	    Mjerenje je već zaključao drugi korisnik
500	    Interna serverska greška

*/
