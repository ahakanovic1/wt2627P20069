const express = require("express");
const path = require("node:path");

const app = express();
const PORT = 3000;

//omogucava expressu da cita JSON tijela zahtjeva
app.use(express.json());

//posluzivanje javnih datoteka
app.use("/css",express.static(path.join(__dirname,"css")));
app.use("/js", express.static(path.join(__dirname,"js")));
app.use("/slike",express.static(path.join(__dirname,"slike")));

//privremena ruta za provjeru rada servera
app.get("/provjera", (req,res) =>{
    res.status(200).json({
        message: "EcoTrack backend radi!"
    });
});

app.listen(PORT, () => {
    console.log(`Ecotrack server: http://localhost:${PORT}`);
});