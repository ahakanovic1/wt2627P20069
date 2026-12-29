/*

Bez ovog modula, tvoj app.js bi morao na svakom mjestu gdje korisnik
klikne dugme(CRUD operacije) sam pisati fetch(), postavljati zaglavlja(headers)
POSREDNIK IZMEDJU app.js i server.js
DRY-logika za posaljiZahtjev je napsiana samo jednom a ne 6 puta
app.js ne mora poznavati HTTp zahtjev on samo kaze ja sam metoda dodaj ovo mjerenje

*/
//IIFE -Immediately Invoke Function Expression, ona se odmah izvrsava,
//a sve sto je unutar nje je privatni dio modula
const PoziviAjax = (function () {

    //Osnovna putanja REST API-ja
    const osnovnaPutanja = "/api/mjerenja";

    //privatna metoda koja formira i salje HTTP zahtejv
    async function posaljiZahtjev(
        metoda,//HTTP metoda 
        putanja,//URL
        tijelo,//podaci koje saljemo unutar req.body
        callback//funkcija koja ce pozavati server
    ){

        let statusCode;
        let responseJson;

        try {

            // Definišemo HTTp metodu zahtjeva
            const opcije = {
                method: metoda
            };

            //ako zahtjev ima tijelo saljemo ga u JSON formatu
            if(tijelo !== undefined){

                //obavjestavamo server da mu tekst saljemo u JSON formatu
                opcije.headers = {
                    "Content-type": "application/json"
                };

                //pretvaranje JavaScript objekta u JSON string
                opcije.body = JSON.stringify(tijelo);
            }

            //Asinhrono saljemo zahtjev prema serveru
            const odgovor = await fetch(putanja, opcije);

            // Preuzimamo HTTP status odgovora
            statusCode = odgovor.status;

            try{

            //Pokusamo pretvoriti odgovor servera u JavaScript objekat
            responseJson = await odgovor.json();

            }catch(greska){

                // Server nije vratio validan JSON
                 responseJson = {
                    message: "Server nije vratio validan JSON odgovor."
                };
            }
        }catch(greska){

            //Mrezna greska ili neuspjesna komunikaciaj sa serverom
            // Status 0 oznacava da nismo dobili HTTP odgovor
            statusCode = 0;

            responseJson = {
                message: "komunikacija sa serverom nije uspjela."
            };
        }
        
        // Callback se poziva bez obzira na uspjeh zahtjeva
        callback(statusCode, responseJson);
    }

    //Privatna metoda za pretvaranje filtera u query String
    function kreirajQueryString(filter) {

        //Ako filter nije proslijedjen, vracamo prazan string
        if(!filter){

            return "";
        }

        const parametri = new URLSearchParams();

        //Prolazak kroz parove kljuc vrijednost filtera
        for(const [kljuc,vrijednost] of Object.entries(filter)) {

            if (vrijednost !== undefined &&
                vrijednost !== null && 
                vrijednost !== ""){

                    parametri.append(kljuc, vrijednost);
            }
        }

        const queryString = parametri.toString();

        return queryString ? `?${queryString}` : "";
    }

    //Javni interfejs modula
    return{

        //dohvatanje svih mjerenja ili filtrirane liste
        dajMjerenja: function (filter, callback) {

            const queryString = kreirajQueryString(filter);

            return posaljiZahtjev(
                "GET",
                osnovnaPutanja + queryString,
                undefined,
                callback
            );
        },

        //Dodavanje novog mjerenja
        dodajMjerenje: function (mjerenje, callback) {

            return posaljiZahtjev(
                "POST",
                osnovnaPutanja,
                mjerenje,
                callback
            );
        },

        //Uredjivanje postojeceg mjerenja
        urediMjerenje: function(id, userId, izmjene, callback) {

            return posaljiZahtjev(
                "PUT",
                `${osnovnaPutanja}/${encodeURIComponent(id)}`,
                {
                    userId,
                    izmjene
                },
                callback
            );
        },

        obrisiMjerenje: function(id, userId, callback) {

            return posaljiZahtjev(
                "DELETE",
                `${osnovnaPutanja}/${encodeURIComponent(id)}`,
                {
                    userId
                },
                callback
            );
        },

        zakljucajMjerenje: function (id, userId, callback) {

            return posaljiZahtjev(
                "POST",
                `${osnovnaPutanja}/${encodeURIComponent(id)}/lock`,
                {
                    userId
                },
                callback
            );
        },

        //Otkljucavanje mjerenja
        otkljucajMjerenje: function(id, userId, callback) {

            return posaljiZahtjev(
                "DELETE",
                `${osnovnaPutanja}/${encodeURIComponent(id)}/lock`,
                {
                    userId
                },
                callback
            );
        }
    };
})();

//Omogucavamo pristup modulu iz app.js
if(typeof window !== "undefined") {

    window.PoziviAjax = PoziviAjax;
}