//Zakljucavanja cuvamo iskljucivo u RAM-u
//Kljuc je ID mjerenja, a vrijednost je ID korisnika.

const zakljucavanja = new Map();

//provjeravamo da li je korisnik vlasnik bas tog mjerenja
function jeVlasnik(id, userId){
    return zakljucavanja.has(id) &&
           zakljucavanja.get(id) === userId;
}

//Zakljucavanje mjerenja,gledamo da li je to mjerenje zakljucano od drugog korisnika,
//brisemo druga zakljucavanja trenutnog korisnika ako ih ima
//postavljamo zakljucavanje an trenutnog usera
function zakljucajMjerenje(id, userId){
    
    if(
        zakljucavanja.has(id) && 
        !jeVlasnik(id, userId)
    ){
        return false;
    }

    //Korisnik moze imati najvise jedno zakljucano mjerenje
    //Pronalazimo i oslobadjamo njegovo prethodno mjerenje

    for(const [zakljucaniId, vlasnik] of zakljucavanja) {

        if(vlasnik === userId && zakljucaniId !== id){

            zakljucavanja.delete(zakljucaniId);

            break;
        }
    }

    //Zakljucavamo novo mjerenje
    zakljucavanja.set(id, userId);

    return true
}

function otkljucajMjerenje(id, userId){

    //Samo vlasnik iam pravo da otkljuca mjerenje
    if(!jeVlasnik(id, userId)){
        return false;
    }

    zakljucavanja.delete(id);

    return true;
}

//Izvoz javnih metoda za koristenje u server.js
module.exports = {
    jeVlasnik,
    zakljucajMjerenje,
    otkljucajMjerenje
};