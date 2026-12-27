Radimo preko atomskog upisa:
1. Kreiramo privremenu datoteku
2. U nju prepisemo citav sadrzaj vec postojecih mjerenja
3. Sacekamo da se upis uspjesno zavrsi
4. Privremenom datotekom zamijenimo originalnu pomocu rename()

Koristimo pravilo zakljucavanja kako ne bi doslo da konflikta prilikom izmijena ili brisanja mjerenja
PESSIMISTIC LOCKING zakljucavanje podataka za korisnika prije njihove stvarne izmjene

1. Svaki korisnik ima jednistven cjelobrojni id userId
2. Jedan korisnik moze imati najvije jedno zakljucano mjerenje
3. Jedno mjerenje ne mogu istovremeno zakljucati dva razlicita korisnika (prvi korisnik ga zakljuca drugi dobije status 409 Conflict emarge)
4. Zakljucavanjem novog mjerenja automatski se oslobađa prethodno mjerenje istog korisnika
5. Samo vlasnik zakljucavanja moze otkljucati mjerenje
6. Stanaj zakljucavanja se cuvaju u RAM-u
7. U narednoj fazi PUT i DELETE zahtijevat ce zakljucavanje i automatski ce otkljucavati mjerenje nakon uspjesne operacije

IDENTIFIKATOR MJERENJA SE PROSLJEDJUJE KROZ URL req.params.id = mjerenje.id dok se kroz tijelo HTTP zahtjeva req.body prosljedjuje userId 

JAVASCRIPT MAP za pamcenje zakljucavanja
kljuc je ID mjerenja
vrijendost je ID korisnika

Metoda	Namjena
set(1, 2)	Postavlja korisnika 2 kao vlasnika mjerenja 1
get(1)	Vraća vlasnika mjerenja 1
has(1)	Provjerava postoji li zaključavanje mjerenja 1
delete(1)	Uklanja zaključavanje mjerenja 1
size	Vraća ukupan broj zaključavanja