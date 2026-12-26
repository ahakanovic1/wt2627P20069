const express = require("express");
const path = require("node:path");

const {
    dajMjerenja,
    izmijeniMjerenja
} = require("./lib/mjerenjaRepo");

const {
    validirajMjerenje
} = require("./lib/validacija");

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

            return res.status(400).json({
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

//Obrada serverskih gresaka mjesto na koje prelazimo u slucaju greske odnosno pozivom next(greska) preskace se ostatak middleware
app.use((greska, req, res, next) => {

    if(greska.type === "entity.parse.faile") {

        return res.status(400).json({
            greske: [{
                polje: "obj",
                poruka: "Neispravan JSOn zahtjev."
            }]
        });
    }

    console.error(greska);

    res.status(500).json({
        message: "Doslo je od greske na serveru!"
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

Status	        Značenje
200	        Zahtjev je uspješno obrađen
400	        Klijent je poslao neispravne podatke
404	        Traženo mjerenje ne postoji
500	        Dogodila se interna serverska greška

*/
