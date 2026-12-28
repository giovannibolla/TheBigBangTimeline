"""Come le classi di Wikidata diventano materie e tipi di avvenimento.

Ogni elemento Wikidata ha una o più classi (P31). Risaliamo l'albero delle
sottoclassi (P279) finché incontriamo una delle radici elencate qui sotto.
"""

# chiave -> (etichetta, famiglia). La famiglia decide il colore.
MATERIE = {
    "politica": ("Politica e stati", "potere"),
    "guerra": ("Guerre e conflitti", "potere"),
    "economia": ("Economia", "potere"),
    "scienze": ("Scienze", "sapere"),
    "medicina": ("Medicina e salute", "sapere"),
    "epidemie": ("Epidemie", "sapere"),
    "tecnologia": ("Tecnologia", "sapere"),
    "invenzioni": ("Invenzioni e scoperte", "sapere"),
    "spazio": ("Astronomia e spazio", "sapere"),
    "geologia": ("Geologia", "terra"),
    "natura": ("Natura e biologia", "terra"),
    "geografia": ("Geografia ed esplorazioni", "terra"),
    "disastri": ("Disastri", "terra"),
    "clima": ("Eventi climatici estremi", "terra"),
    "letteratura": ("Letteratura", "cultura"),
    "arte": ("Arte e architettura", "cultura"),
    "musica": ("Musica", "cultura"),
    "cinema": ("Cinema e TV", "cultura"),
    "antropologia": ("Antropologia", "societa"),
    "religione": ("Religione e filosofia", "societa"),
    "sport": ("Sport", "societa"),
    "societa": ("Società ed epoche", "societa"),
}
FAMIGLIE = {
    "potere": "Potere", "sapere": "Sapere", "terra": "Terra",
    "cultura": "Cultura", "societa": "Società",
}
TIPI = {
    "evento": "Eventi storici",
    "periodo": "Periodi di almeno un anno",
    "scoperta": "Scoperte e missioni",
    "opera": "Opere",
    "nascita": "Nascite",
    "morte": "Morti",
}

# radice Wikidata -> materie
RADICI_MATERIE = {}


def _m(materie, ids):
    for i in ids.split():
        RADICI_MATERIE["Q" + i] = materie.split()


_m("guerra", "198 178561 180684 188055 831663 645883 2001676 124734 3199915 41397 467011 2223653")
_m("politica", "40231 131569 10931 45382 3882219 3024240 6256 7275 7278 273120 49773 820655 43109 209715 48349 484652")
_m("disastri", "3839081 8065 171558 744913 168983 168247")
_m("clima disastri", "8068 8081 8092 43059 81054 121742 148942 205418 215864 642683 741507 860333 1063457 2696963 "
                     "16332653 75079023")
_m("disastri clima", "169950")
_m("geologia clima", "49367 602963")
_m("epidemie medicina", "44512 12184 3241045")
_m("geologia disastri", "7944 8070 7692360")
_m("geologia", "8072 55818 754897 392928")
_m("scienze", "11344 11173 336 65943 17737 3918")
_m("natura", "16521 7187")
_m("medicina", "12136 12140")
_m("spazio", "3887 6999 2133344 40218 26529 5916 3863")
_m("geografia", "2401485 515 486972 56061 23442")
_m("tecnologia", "39546 11019 7397 1183543 42889 9143 7889")
_m("letteratura", "7725634 571 8261 47461344 5185279 25379 378427 8274")
_m("arte", "3305213 860861 838948 41176 811979 4989906 968159")
_m("musica", "2188189 482994 134556 105543609 182832")
_m("cinema", "11424 5398426 15416 4220917")
_m("sport", "16510064 27020041 18608583 13406554 500834 5389")
_m("religione", "9174 51645 179461 16970")
_m("economia", "4830453 290178 8142")
_m("societa", "83267 1520311 34770")
_m("politica", "24706 15238777 625994 263233 15221623 877358 1072326 175331 2288051 900406 321839 62662439 "
               "334516 934744 213541 7157512 26805735 202875 1371819 861911 131569 93288 2761147")
_m("guerra", "177716 379693 1262732 192623 114350932 750215 176799")
_m("religione", "111161 10551516 950249 189819")
_m("cinema", "27787439 115915867 136819118")
_m("musica", "1573906")
_m("sport", "622521 476028 31629 2231681")
_m("scienze", "113145171 131299 336 60137545 2996394 413 7991 11862829 483247")
_m("medicina", "11190")
_m("tecnologia guerra", "728")
_m("natura", "55814 7239")
_m("spazio", "21605492 797476")
_m("disastri", "756721")
_m("tecnologia", "124078422 1301433 12772819 1485500 2424752 11016 121359")
_m("arte", "172754")
_m("antropologia", "23404 465299 839954 41710 177626 43616 4204501 8432 4773904 3621491")
_m("antropologia societa", "15401633 15401699")
_m("societa", "11514315 6428674 4504495 62391930 132821")
# professioni (P106)
_m("politica", "82955 116 2304859 372436 212238 193391 30461 16533 40348 185351")
_m("guerra", "47064 189290")
_m("scienze", "901 170790 169470 593644 14467526 201788 3400985")
_m("geologia", "520549")
_m("spazio", "11063 11631")
_m("natura", "2374149 864503")
_m("medicina", "39631")
_m("tecnologia", "81096 13582652")
_m("tecnologia invenzioni", "205375")
_m("letteratura", "36180 49757 6625963 214917 333634")
_m("arte", "1028181 1281618 42973 483501 33231 3501317")
_m("musica", "36834 639669 177220 15981151")
_m("cinema", "33999 28389 3282637 2526255 245068 947873")
_m("sport", "2066131 937857 3665646 2309784 11338576 10833314 11513337 10871364")
_m("religione", "4964182 42603 432386 2259532 1234713 250867 611644")
_m("economia", "43845 131524 188094 806798")
_m("geografia", "11900058")
_m("societa", "1930187 4610556 5716684")

# radice Wikidata -> gruppo; l'ordine conta: vince il primo gruppo trovato
RADICI_GRUPPI = [
    ("escludi", "14136353 4167836 14204246 21286738 11266439 577 3186692 578 39911 36507 205892 47150325 47018478 13406463 4167410 18340550 17524420"),
    ("persona", "5"),
    ("opera", "7725634 571 47461344 838948 2188189 482994 134556 105543609 11424 5398426 15416 "
              "3305213 860861 7889 41176 811979 4989906 7397 8274"),
    ("taxon", "16521"),
    ("citta", "515 486972"),
    ("stato", "3024240 6256 7275 48349"),
    ("evento", "11483816 1190554 1656682 198 178561 180684 40231 131569 10931 3839081 500834"),
    ("periodo", "11514315 754897 392928 968159 8432 465299 15401699 630830 4204501 164950"),
    ("org", "4830453 484652 3918 7278"),
]
# generi della linea umana: le specie non hanno una classe che le distingua dagli altri viventi
OMINIDI = ("Homo ", "Uomo di ", "Australopithecus", "Paranthropus", "Ardipithecus", "Sahelanthropus", "Orrorin", "Kenyanthropus")

GRUPPI = {}
for _nome, _ids in RADICI_GRUPPI:
    for _i in _ids.split():
        GRUPPI.setdefault("Q" + _i, _nome)
ORDINE_GRUPPI = [n for n, _ in RADICI_GRUPPI]

CONTINENTI = {
    "Q46": "Europa", "Q48": "Asia", "Q15": "Africa",
    "Q49": "America settentrionale", "Q18": "America meridionale",
    "Q538": "Oceania", "Q55643": "Oceania", "Q3960": "Oceania",
    "Q51": "Antartide", "Q27611": "America settentrionale",
    "Q828": "America settentrionale",
}

# Scegliendo una nazione di oggi si trovano anche gli eventi dei suoi stati storici.
PAESI_STORICI = {k: tuple("Q" + i for i in v.split()) for k, v in {
    "Q38": "172579 838931 1747689 17167 2277 42834 170174 4948 174306 148540 188586 173065 165154 3932080 153529",
    "Q142": "70972 71084 146246 46370 58296 170604",
    "Q183": "1206012 7318 43287 41304 713750 16957 27306 153015 154195 159631 164079 706018 151624 2415901 12548 157367 529605 38872",
    "Q145": "174193 161885 179876 230791 8680 330362 21 25 22",
    "Q159": "34266 15180 2305208 139319 186096 1108445",
    "Q29": "3399982 766543 217196 175276 171740 204920 80702 1337854 836676 6123746",
    "Q45": "45670",
    "Q40": "131964 28513 533534 153136 699964 12548",
    "Q28": "171150 28513 1470101 600018 16410 253094 16056854 940741",
    "Q36": "172107 207272 8890160 1649871 696908",
    "Q55": "170072 29999", "Q35": "756617", "Q218": "203493",
    "Q41": "12544 844930 83958 181254", "Q43": "12560 12544 975405",
    "Q17": "188712 205662 736839", "Q148": "8733 13426199 9683 7462 12060881 814959",
    "Q884": "28179 28233", "Q423": "28179 28233", "Q668": "129286 112660052 1775277 33296",
    "Q79": "11768 124943 170468 3087763", "Q794": "389688 83891 63158027 18234383",
    "Q869": "841364 1155700 1115291", "Q836": "1062422", "Q30": "81931", "Q96": "170603",
    "Q213": "33946 140359", "Q214": "33946 140359", "Q219060": "193714 42620 23792",
    "Q403": "83286 36704 191077 15102440", "Q224": "83286 36704 153128", "Q215": "83286 36704",
    "Q225": "83286 36704", "Q221": "83286 36704", "Q236": "83286 36704",
    "Q230": "154667", "Q399": "208404", "Q27": "215530 31747", "Q33": "62633", "Q37": "49683",
}.items()}

# Stati a cui Wikidata non assegna un continente.
CONTINENTE_DI = {
    "Q1747689": "Europa Africa Asia", "Q2305208": "Europa Asia", "Q2022162": "Asia", "Q841364": "Asia",
    "Q1062422": "Asia", "Q186096": "Europa Asia", "Q180114": "Africa Asia", "Q213638": "Europa Asia",
    "Q12557": "Asia Europa", "Q79965": "Asia Europa", "Q58296": "Europa", "Q814959": "Asia", "Q3932080": "Europa",
    "Q3281269": "Europa", "Q216786": "Asia", "Q180465": "Asia Africa", "Q235030": "Asia", "Q169460": "Asia",
}
