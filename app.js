// Food Health Tracker - MealPlan-driven client logic
// Note: Static frequency/weekly columns (Overall cols D & E) are intentionally
// NOT used for logged frequencies, monthly totals, or KPIs.

const EMPTY_KPI = "—";
const STORAGE_KEY = "fht_mealplan_entries_v1";

const FOODS = [
  {
    "name": "Broccoli",
    "qty": "400g",
    "grams": 375,
    "freq": 1,
    "weeklyQty": 375,
    "nutri": "A",
    "yuka": 100,
    "off": 100,
    "epi": 98,
    "health": 98,
    "impact": 180
  },
  {
    "name": "Apple",
    "qty": "1p",
    "grams": 90,
    "freq": 7,
    "weeklyQty": 630,
    "nutri": "A",
    "yuka": 100,
    "off": 100,
    "epi": 95,
    "health": 97.25,
    "impact": 297.675
  },
  {
    "name": "Kounoupidi",
    "qty": "400g",
    "grams": 400,
    "freq": 1,
    "weeklyQty": 400,
    "nutri": "A",
    "yuka": 100,
    "off": 100,
    "epi": 95,
    "health": 97.25,
    "impact": 189
  },
  {
    "name": "Aktinidio",
    "qty": "1p",
    "grams": 70,
    "freq": 3.5,
    "weeklyQty": 245,
    "nutri": "A",
    "yuka": 100,
    "off": 100,
    "epi": 95,
    "health": 97.25,
    "impact": 115.7625
  },
  {
    "name": "Praso",
    "qty": "200g",
    "grams": 200,
    "freq": 0.5,
    "weeklyQty": 100,
    "nutri": "A",
    "yuka": 100,
    "off": 100,
    "epi": 95,
    "health": 97.25,
    "impact": 47.25
  },
  {
    "name": "Onions",
    "qty": "25g",
    "grams": 25,
    "freq": 4,
    "weeklyQty": 100,
    "nutri": "A",
    "yuka": 100,
    "off": 100,
    "epi": 95,
    "health": 97.25,
    "impact": 47.25
  },
  {
    "name": "Piperies",
    "qty": "20g",
    "grams": 20,
    "freq": 1,
    "weeklyQty": 20,
    "nutri": "A",
    "yuka": 100,
    "off": 100,
    "epi": 95,
    "health": 97.25,
    "impact": 9.45
  },
  {
    "name": "Spanaki",
    "qty": "130g",
    "grams": 130,
    "freq": 0.5,
    "weeklyQty": 65,
    "nutri": "A",
    "yuka": 100,
    "off": 95,
    "epi": 98,
    "health": 96.75,
    "impact": 30.3875
  },
  {
    "name": "Karota Frozen",
    "qty": "25g",
    "grams": 25,
    "freq": 3,
    "weeklyQty": 75,
    "nutri": "A",
    "yuka": 100,
    "off": 100,
    "epi": 92,
    "health": 96.5,
    "impact": 34.875
  },
  {
    "name": "Laxano",
    "qty": "100g",
    "grams": 100,
    "freq": 1,
    "weeklyQty": 100,
    "nutri": "A",
    "yuka": 100,
    "off": 97,
    "epi": 95,
    "health": 96.5,
    "impact": 46.5
  },
  {
    "name": "Domatinia",
    "qty": "125g",
    "grams": 125,
    "freq": 1,
    "weeklyQty": 125,
    "nutri": "A",
    "yuka": 100,
    "off": 96,
    "epi": 95,
    "health": 96.25,
    "impact": 57.8125
  },
  {
    "name": "Banana",
    "qty": "1p",
    "grams": 118,
    "freq": 3.5,
    "weeklyQty": 413,
    "nutri": "A",
    "yuka": 100,
    "off": 100,
    "epi": 90,
    "health": 96,
    "impact": 189.98
  },
  {
    "name": "Mache",
    "qty": "45g",
    "grams": 45,
    "freq": 0.75,
    "weeklyQty": 33.75,
    "nutri": "A",
    "yuka": 100,
    "off": 95,
    "epi": 95,
    "health": 96,
    "impact": 15.525
  },
  {
    "name": "Axladi",
    "qty": "1p",
    "grams": 178,
    "freq": 0.5,
    "weeklyQty": 89,
    "nutri": "A",
    "yuka": 100,
    "off": 97,
    "epi": 92,
    "health": 95.75,
    "impact": 40.7175
  },
  {
    "name": "Stafylia Lefka",
    "qty": "100g",
    "grams": 100,
    "freq": 0.5,
    "weeklyQty": 50,
    "nutri": "A",
    "yuka": 100,
    "off": 100,
    "epi": 88,
    "health": 95.5,
    "impact": 22.75
  },
  {
    "name": "Laxanika",
    "qty": "200g",
    "grams": 200,
    "freq": 1,
    "weeklyQty": 200,
    "nutri": "A",
    "yuka": 100,
    "off": 93,
    "epi": 95,
    "health": 95.5,
    "impact": 91
  },
  {
    "name": "Orange",
    "qty": "1p",
    "grams": 130,
    "freq": 1,
    "weeklyQty": 130,
    "nutri": "A",
    "yuka": 100,
    "off": 95,
    "epi": 92,
    "health": 95.25,
    "impact": 58.825
  },
  {
    "name": "Lemon",
    "qty": "1p",
    "grams": 60,
    "freq": 2.5,
    "weeklyQty": 150,
    "nutri": "A",
    "yuka": 100,
    "off": 96,
    "epi": 90,
    "health": 95,
    "impact": 67.5
  },
  {
    "name": "Arakas",
    "qty": "150g",
    "grams": 150,
    "freq": 0.5,
    "weeklyQty": 75,
    "nutri": "A",
    "yuka": 100,
    "off": 95,
    "epi": 90,
    "health": 94.75,
    "impact": 33.5625
  },
  {
    "name": "Karoto",
    "qty": "1p",
    "grams": 60,
    "freq": 0.5,
    "weeklyQty": 30,
    "nutri": "A",
    "yuka": 100,
    "off": 90,
    "epi": 95,
    "health": 94.75,
    "impact": 13.425
  },
  {
    "name": "Fasolia",
    "qty": "200g",
    "grams": 200,
    "freq": 0.3325,
    "weeklyQty": 66.5,
    "nutri": "A",
    "yuka": 90,
    "off": 100,
    "epi": 95,
    "health": 93.75,
    "impact": 29.09375
  },
  {
    "name": "Skordo",
    "qty": "5g",
    "grams": 5,
    "freq": 3,
    "weeklyQty": 15,
    "nutri": "A",
    "yuka": 100,
    "off": 90,
    "epi": 90,
    "health": 93.5,
    "impact": 6.525
  },
  {
    "name": "Fasolakia",
    "qty": "200g",
    "grams": 200,
    "freq": 0.5,
    "weeklyQty": 100,
    "nutri": "A",
    "yuka": 90,
    "off": 96,
    "epi": 95,
    "health": 92.75,
    "impact": 42.75
  },
  {
    "name": "Fakies",
    "qty": "60g",
    "grams": 60,
    "freq": 0.3325,
    "weeklyQty": 19.95,
    "nutri": "A",
    "yuka": 90,
    "off": 95,
    "epi": 95,
    "health": 92.5,
    "impact": 8.47875
  },
  {
    "name": "Poltos",
    "qty": "55g",
    "grams": 55,
    "freq": 4,
    "weeklyQty": 220,
    "nutri": "A",
    "yuka": 90,
    "off": 93,
    "epi": 85,
    "health": 89.5,
    "impact": 86.9
  },
  {
    "name": "Rigani",
    "qty": "1ts",
    "grams": 1.5,
    "freq": 2,
    "weeklyQty": 3,
    "nutri": "B",
    "yuka": 100,
    "off": 100,
    "epi": 75,
    "health": 89.25,
    "impact": 1.1775
  },
  {
    "name": "Pop Corn",
    "qty": "1 bowl",
    "grams": 25,
    "freq": 0.25,
    "weeklyQty": 6.25,
    "nutri": "A",
    "yuka": 90,
    "off": 100,
    "epi": 75,
    "health": 88.75,
    "impact": 2.421875
  },
  {
    "name": "Persil",
    "qty": "1ts",
    "grams": 0.8,
    "freq": 3,
    "weeklyQty": 2.4,
    "nutri": "A",
    "yuka": 90,
    "off": 89,
    "epi": 80,
    "health": 87.25,
    "impact": 0.894
  },
  {
    "name": "Kotopoulo",
    "qty": "125g",
    "grams": 125,
    "freq": 1,
    "weeklyQty": 125,
    "nutri": "A",
    "yuka": 90,
    "off": 94,
    "epi": 68,
    "health": 85.5,
    "impact": 44.375
  },
  {
    "name": "Revythia",
    "qty": "200g",
    "grams": 200,
    "freq": 0.3325,
    "weeklyQty": 66.5,
    "nutri": "A",
    "yuka": 75,
    "off": 87,
    "epi": 95,
    "health": 85.25,
    "impact": 23.44125
  },
  {
    "name": "Pepper",
    "qty": "1ts",
    "grams": 2.4,
    "freq": 5,
    "weeklyQty": 12,
    "nutri": "B",
    "yuka": 100,
    "off": 85,
    "epi": 70,
    "health": 84.25,
    "impact": 4.11
  },
  {
    "name": "Karydia",
    "qty": "15g",
    "grams": 15,
    "freq": 0.75,
    "weeklyQty": 11.25,
    "nutri": "A",
    "yuka": 84,
    "off": 69,
    "epi": 95,
    "health": 83.9,
    "impact": 3.81375
  },
  {
    "name": "Giaourti",
    "qty": "1p",
    "grams": 125,
    "freq": 4,
    "weeklyQty": 500,
    "nutri": "A",
    "yuka": 84,
    "off": 86,
    "epi": 75,
    "health": 83.15,
    "impact": 165.75
  },
  {
    "name": "Kalaboki",
    "qty": "100g",
    "grams": 100,
    "freq": 0.25,
    "weeklyQty": 25,
    "nutri": "A",
    "yuka": 90,
    "off": 85,
    "epi": 65,
    "health": 82.5,
    "impact": 8.125
  },
  {
    "name": "Kimas",
    "qty": "4p",
    "grams": 100,
    "freq": 1,
    "weeklyQty": 100,
    "nutri": "A",
    "yuka": 95,
    "off": 88,
    "epi": 35,
    "health": 77.5,
    "impact": 27.5
  },
  {
    "name": "Kanela Stick",
    "qty": "1/2",
    "grams": 3,
    "freq": 1,
    "weeklyQty": 3,
    "nutri": "B",
    "yuka": 80,
    "off": 100,
    "epi": 75,
    "health": 82.25,
    "impact": 0.9675
  },
  {
    "name": "Espresso",
    "qty": "1p",
    "grams": 8,
    "freq": 15,
    "weeklyQty": 120,
    "nutri": "B",
    "yuka": 90,
    "off": 95,
    "epi": 65,
    "health": 82,
    "impact": 38.4
  },
  {
    "name": "Corn Flakes Classic",
    "qty": "10g",
    "grams": 10,
    "freq": 1,
    "weeklyQty": 10,
    "nutri": "A",
    "yuka": 90,
    "off": 78,
    "epi": 65,
    "health": 80.75,
    "impact": 3.075
  },
  {
    "name": "Rice",
    "qty": "50g",
    "grams": 50,
    "freq": 1.5,
    "weeklyQty": 75,
    "nutri": "A",
    "yuka": 90,
    "off": 93,
    "epi": 50,
    "health": 80.75,
    "impact": 23.0625
  },
  {
    "name": "Egg",
    "qty": "1p",
    "grams": 53,
    "freq": 2,
    "weeklyQty": 106,
    "nutri": "A",
    "yuka": 84,
    "off": 82,
    "epi": 65,
    "health": 79.65,
    "impact": 31.429
  },
  {
    "name": "Paksimadia",
    "qty": "5p",
    "grams": 65,
    "freq": 1.25,
    "weeklyQty": 81.25,
    "nutri": "A",
    "yuka": 90,
    "off": 66,
    "epi": 72,
    "health": 79.5,
    "impact": 23.96875
  },
  {
    "name": "Potatoes",
    "qty": "10g",
    "grams": 10,
    "freq": 32,
    "weeklyQty": 320,
    "nutri": "A",
    "yuka": 78,
    "off": 77,
    "epi": 75,
    "health": 78.8,
    "impact": 92.16
  },
  {
    "name": "Makaronia",
    "qty": "100g",
    "grams": 100,
    "freq": 0.5,
    "weeklyQty": 50,
    "nutri": "A",
    "yuka": 90,
    "off": 90,
    "epi": 45,
    "health": 78.75,
    "impact": 14.375
  },
  {
    "name": "Gala",
    "qty": "200ml",
    "grams": 200,
    "freq": 1,
    "weeklyQty": 200,
    "nutri": "B",
    "yuka": 84,
    "off": 87,
    "epi": 65,
    "health": 77.9,
    "impact": 55.8
  },
  {
    "name": "Paprika",
    "qty": "1ts",
    "grams": 2.4,
    "freq": 0.3325,
    "weeklyQty": 0.798,
    "nutri": "B",
    "yuka": 80,
    "off": 85,
    "epi": 70,
    "health": 77.25,
    "impact": 0.217455
  },
  {
    "name": "Cabillaud",
    "qty": "1p",
    "grams": 100,
    "freq": 1,
    "weeklyQty": 100,
    "nutri": "A",
    "yuka": 84,
    "off": 59,
    "epi": 78,
    "health": 77.15,
    "impact": 27.15
  },
  {
    "name": "Tost",
    "qty": "1p",
    "grams": 37.5,
    "freq": 2.5,
    "weeklyQty": 93.75,
    "nutri": "B",
    "yuka": 90,
    "off": 64,
    "epi": 72,
    "health": 76,
    "impact": 24.375
  },
  {
    "name": "Tuna",
    "qty": "1 can",
    "grams": 90,
    "freq": 0.25,
    "weeklyQty": 22.5,
    "nutri": "A",
    "yuka": 75,
    "off": 60,
    "epi": 75,
    "health": 73.5,
    "impact": 5.2875
  },
  {
    "name": "Xourmades",
    "qty": "6p",
    "grams": 36,
    "freq": 5,
    "weeklyQty": 180,
    "nutri": "C",
    "yuka": 72,
    "off": 76,
    "epi": 80,
    "health": 71.7,
    "impact": 39.06
  },
  {
    "name": "Peanuts",
    "qty": "60g",
    "grams": 60,
    "freq": 5,
    "weeklyQty": 300,
    "nutri": "B",
    "yuka": 72,
    "off": 54,
    "epi": 85,
    "health": 70.45,
    "impact": 61.35
  },
  {
    "name": "Aneth",
    "qty": "1ts",
    "grams": 1,
    "freq": 0.5,
    "weeklyQty": 0.5,
    "nutri": "A",
    "yuka": 48,
    "off": 72,
    "epi": 80,
    "health": 68.3,
    "impact": 0.0915
  },
  {
    "name": "Corn Flakes Honey",
    "qty": "30g",
    "grams": 30,
    "freq": 1,
    "weeklyQty": 30,
    "nutri": "A",
    "yuka": 90,
    "off": 62,
    "epi": 30,
    "health": 68,
    "impact": 5.4
  },
  {
    "name": "Stafides",
    "qty": "25g",
    "grams": 25,
    "freq": 0.75,
    "weeklyQty": 18.75,
    "nutri": "C",
    "yuka": 63,
    "off": 71,
    "epi": 80,
    "health": 67.3,
    "impact": 3.24375
  },
  {
    "name": "Oil Olive",
    "qty": "1tbs",
    "grams": 13,
    "freq": 7,
    "weeklyQty": 91,
    "nutri": "D",
    "yuka": 55,
    "off": 82,
    "epi": 88,
    "health": 66.25,
    "impact": 14.7875
  },
  {
    "name": "Nes",
    "qty": "1ts",
    "grams": 1.8,
    "freq": 10,
    "weeklyQty": 18,
    "nutri": "B",
    "yuka": 90,
    "off": 30,
    "epi": 60,
    "health": 64.5,
    "impact": 2.61
  },
  {
    "name": "Oil Vegetable",
    "qty": "25g",
    "grams": 25,
    "freq": 3,
    "weeklyQty": 75,
    "nutri": "B",
    "yuka": 63,
    "off": 67,
    "epi": 60,
    "health": 64.3,
    "impact": 10.725
  },
  {
    "name": "Corn Flakes Choco",
    "qty": "40g",
    "grams": 40,
    "freq": 1,
    "weeklyQty": 40,
    "nutri": "B",
    "yuka": 90,
    "off": 56,
    "epi": 25,
    "health": 62.25,
    "impact": 4.9
  },
  {
    "name": "Verykoka",
    "qty": "6p",
    "grams": 22,
    "freq": 0,
    "weeklyQty": 0,
    "nutri": "C",
    "yuka": 45,
    "off": 67,
    "epi": 80,
    "health": 60,
    "impact": 0
  },
  {
    "name": "Kyvos",
    "qty": "1/2p",
    "grams": 10,
    "freq": 3,
    "weeklyQty": 30,
    "nutri": "C",
    "yuka": 66,
    "off": 71,
    "epi": 35,
    "health": 57.1,
    "impact": 2.13
  },
  {
    "name": "Fryganies",
    "qty": "1p",
    "grams": 9,
    "freq": 2,
    "weeklyQty": 18,
    "nutri": "C",
    "yuka": 57,
    "off": 62,
    "epi": 45,
    "health": 54.2,
    "impact": 0.756
  },
  {
    "name": "Burger Buns",
    "qty": "1p",
    "grams": 82.5,
    "freq": 1,
    "weeklyQty": 82.5,
    "nutri": "B",
    "yuka": 49,
    "off": 66,
    "epi": 40,
    "health": 54.15,
    "impact": 3.42375
  },
  {
    "name": "Elies",
    "qty": "7p",
    "grams": 22,
    "freq": 1.25,
    "weeklyQty": 27.5,
    "nutri": "D",
    "yuka": 57,
    "off": 50,
    "epi": 65,
    "health": 53.2,
    "impact": 0.88
  },
  {
    "name": "Baguette",
    "qty": "1/2",
    "grams": 125,
    "freq": 10,
    "weeklyQty": 1250,
    "nutri": "C",
    "yuka": 50,
    "off": 50,
    "epi": 42,
    "health": 48,
    "impact": -25
  },
  {
    "name": "Kaseri",
    "qty": "1p",
    "grams": 20,
    "freq": 3,
    "weeklyQty": 60,
    "nutri": "C",
    "yuka": 39,
    "off": 57,
    "epi": 48,
    "health": 47.4,
    "impact": -1.56
  },
  {
    "name": "Voutyro",
    "qty": "10g",
    "grams": 10,
    "freq": 2.5,
    "weeklyQty": 25,
    "nutri": "C",
    "yuka": 51,
    "off": 37,
    "epi": 40,
    "health": 44.6,
    "impact": -1.35
  },
  {
    "name": "Zambon",
    "qty": "1p",
    "grams": 33,
    "freq": 0.5,
    "weeklyQty": 16.5,
    "nutri": "B",
    "yuka": 39,
    "off": 60,
    "epi": 20,
    "health": 44.15,
    "impact": -0.96525
  },
  {
    "name": "Foccacia",
    "qty": "1p",
    "grams": 300,
    "freq": 1,
    "weeklyQty": 300,
    "nutri": "C",
    "yuka": 45,
    "off": 50,
    "epi": 30,
    "health": 43.25,
    "impact": -20.25
  },
  {
    "name": "Ketchup",
    "qty": "1ts",
    "grams": 5,
    "freq": 0.5,
    "weeklyQty": 2.5,
    "nutri": "D",
    "yuka": 48,
    "off": 52,
    "epi": 35,
    "health": 43.05,
    "impact": -0.17375
  },
  {
    "name": "Marmelada Fraise",
    "qty": "25g",
    "grams": 25,
    "freq": 1,
    "weeklyQty": 25,
    "nutri": "D",
    "yuka": 42,
    "off": 60,
    "epi": 30,
    "health": 41.7,
    "impact": -2.075
  },
  {
    "name": "Nuggets",
    "qty": "2p",
    "grams": 30,
    "freq": 1,
    "weeklyQty": 30,
    "nutri": "C",
    "yuka": 45,
    "off": 47,
    "epi": 25,
    "health": 41.25,
    "impact": -2.625
  },
  {
    "name": "Feta",
    "qty": "100g",
    "grams": 100,
    "freq": 1,
    "weeklyQty": 100,
    "nutri": "D",
    "yuka": 33,
    "off": 47,
    "epi": 48,
    "health": 39.8,
    "impact": -10.2
  },
  {
    "name": "Salt",
    "qty": "1pinch",
    "grams": 1,
    "freq": 10,
    "weeklyQty": 10,
    "nutri": "E",
    "yuka": 34,
    "off": 68,
    "epi": 30,
    "health": 37.9,
    "impact": -1.21
  },
  {
    "name": "Meli",
    "qty": "10g",
    "grams": 10,
    "freq": 2,
    "weeklyQty": 20,
    "nutri": "D",
    "yuka": 15,
    "off": 74,
    "epi": 35,
    "health": 37,
    "impact": -2.6
  },
  {
    "name": "Beer",
    "qty": "1 can",
    "grams": 500,
    "freq": 1,
    "weeklyQty": 500,
    "nutri": "D",
    "yuka": 35,
    "off": 60,
    "epi": 20,
    "health": 36.75,
    "impact": -66.25
  },
  {
    "name": "Cheese Puffs",
    "qty": "1 sac",
    "grams": 140,
    "freq": 1,
    "weeklyQty": 140,
    "nutri": "D",
    "yuka": 37,
    "off": 45,
    "epi": 15,
    "health": 32.45,
    "impact": -24.57
  },
  {
    "name": "Sugar",
    "qty": "1ts",
    "grams": 4.8,
    "freq": 5,
    "weeklyQty": 24,
    "nutri": "E",
    "yuka": 10,
    "off": 74,
    "epi": 15,
    "health": 27.25,
    "impact": -5.46
  },
  {
    "name": "Vinegrette Creme",
    "qty": "5ml",
    "grams": 5,
    "freq": 0.75,
    "weeklyQty": 3.75,
    "nutri": "E",
    "yuka": 8,
    "off": 53,
    "epi": 35,
    "health": 26.3,
    "impact": -0.88875
  },
  {
    "name": "Sauce Burger",
    "qty": "1ts",
    "grams": 4.8,
    "freq": 1,
    "weeklyQty": 4.8,
    "nutri": "D",
    "yuka": 20,
    "off": 27,
    "epi": 25,
    "health": 24.5,
    "impact": -1.224
  },
  {
    "name": "Moustarda",
    "qty": "1ts",
    "grams": 5,
    "freq": 1,
    "weeklyQty": 5,
    "nutri": "E",
    "yuka": 8,
    "off": 28,
    "epi": 50,
    "health": 23.8,
    "impact": -1.31
  },
  {
    "name": "Mayonesse",
    "qty": "1ts",
    "grams": 4.8,
    "freq": 1,
    "weeklyQty": 4.8,
    "nutri": "D",
    "yuka": 5,
    "off": 35,
    "epi": 35,
    "health": 23.75,
    "impact": -1.26
  },
  {
    "name": "Vinegrette",
    "qty": "60g",
    "grams": 60,
    "freq": 1.25,
    "weeklyQty": 75,
    "nutri": "E",
    "yuka": 7,
    "off": 32,
    "epi": 45,
    "health": 23.2,
    "impact": -20.1
  },
  {
    "name": "Coca Cola",
    "qty": "1 can",
    "grams": 330,
    "freq": 1,
    "weeklyQty": 330,
    "nutri": "C",
    "yuka": 39,
    "off": 22,
    "epi": 10,
    "health": 29.15,
    "impact": -68.805
  },
  {
    "name": "Cerice Choco",
    "qty": "8p",
    "grams": 88,
    "freq": 2,
    "weeklyQty": 176,
    "nutri": "E",
    "yuka": 30,
    "off": 25,
    "epi": 15,
    "health": 22,
    "impact": -49.28
  },
  {
    "name": "Noodles",
    "qty": "5p",
    "grams": 260,
    "freq": 0.5,
    "weeklyQty": 130,
    "nutri": "A",
    "yuka": 90,
    "off": 95,
    "epi": 45,
    "health": 80,
    "impact": 39
  },
  {
    "name": "Sauce Soya Salt",
    "qty": "5ml",
    "grams": 5.5,
    "freq": 0.5,
    "weeklyQty": 2.75,
    "nutri": "E",
    "yuka": 60,
    "off": 69,
    "epi": 22,
    "health": 45.25,
    "impact": -0.130625
  }
];

const NUTRIENT_LOOKUP_PER_100G = {
  "Broccoli": {
    "fiber": 2.5,
    "protein": 2.5,
    "potassium": 316,
    "magnesium": 21,
    "calcium": 47,
    "iron": 0.73,
    "vitC": 89.2,
    "vitA": 31,
    "vitB12": 0,
    "calories": 26,
    "fat": 0.3,
    "satFat": 0.1,
    "carbs": 6.6,
    "sugars": 1.1,
    "sodium": 12
  },
  "Apple": {
    "fiber": 2.4,
    "protein": 0.3,
    "potassium": 107,
    "magnesium": 5,
    "calcium": 6,
    "iron": 0.12,
    "vitC": 4.6,
    "vitA": 3,
    "vitB12": 0,
    "calories": 52,
    "fat": 0.2,
    "satFat": 0.03,
    "carbs": 13.8,
    "sugars": 10.4,
    "sodium": 1
  },
  "Kounoupidi": {
    "fiber": 2,
    "protein": 1.9,
    "potassium": 299,
    "magnesium": 15,
    "calcium": 22,
    "iron": 0.42,
    "vitC": 48.2,
    "vitA": 0,
    "vitB12": 0,
    "calories": 25,
    "fat": 0.3,
    "satFat": 0.13,
    "carbs": 5,
    "sugars": 1.9,
    "sodium": 30
  },
  "Aktinidio": {
    "fiber": 3,
    "protein": 1.1,
    "potassium": 312,
    "magnesium": 17,
    "calcium": 34,
    "iron": 0.31,
    "vitC": 92.7,
    "vitA": 4,
    "vitB12": 0,
    "calories": 61,
    "fat": 0.5,
    "satFat": 0.03,
    "carbs": 14.7,
    "sugars": 9,
    "sodium": 3
  },
  "Praso": {
    "fiber": 1.8,
    "protein": 1.5,
    "potassium": 180,
    "magnesium": 28,
    "calcium": 59,
    "iron": 2.1,
    "vitC": 12,
    "vitA": 83,
    "vitB12": 0,
    "calories": 61,
    "fat": 0.3,
    "satFat": 0.04,
    "carbs": 14.2,
    "sugars": 3.9,
    "sodium": 20
  },
  "Onions": {
    "fiber": 1.7,
    "protein": 1.1,
    "potassium": 146,
    "magnesium": 10,
    "calcium": 23,
    "iron": 0.21,
    "vitC": 7.4,
    "vitA": 0,
    "vitB12": 0,
    "calories": 40,
    "fat": 0.1,
    "satFat": 0.04,
    "carbs": 9.3,
    "sugars": 4.2,
    "sodium": 4
  },
  "Piperies": {
    "fiber": 1.6,
    "protein": 0.9,
    "potassium": 199,
    "magnesium": 11,
    "calcium": 8,
    "iron": 0.38,
    "vitC": 122,
    "vitA": 68,
    "vitB12": 0,
    "calories": 26,
    "fat": 0.3,
    "satFat": 0.05,
    "carbs": 6,
    "sugars": 4.2,
    "sodium": 3
  },
  "Spanaki": {
    "fiber": 2.2,
    "protein": 2.9,
    "potassium": 558,
    "magnesium": 79,
    "calcium": 99,
    "iron": 2.71,
    "vitC": 28.1,
    "vitA": 469,
    "vitB12": 0,
    "calories": 23,
    "fat": 0.4,
    "satFat": 0.06,
    "carbs": 3.6,
    "sugars": 0.4,
    "sodium": 79
  },
  "Karota Frozen": {
    "fiber": 3,
    "protein": 0.84,
    "potassium": 236,
    "magnesium": 9,
    "calcium": 30,
    "iron": 0.47,
    "vitC": 3,
    "vitA": 832,
    "vitB12": 0,
    "calories": 37,
    "fat": 0.5,
    "satFat": 0.08,
    "carbs": 8.2,
    "sugars": 4.5,
    "sodium": 55
  },
  "Laxano": {
    "fiber": 2.5,
    "protein": 1.3,
    "potassium": 170,
    "magnesium": 12,
    "calcium": 40,
    "iron": 0.47,
    "vitC": 36.6,
    "vitA": 5,
    "vitB12": 0,
    "calories": 25,
    "fat": 0.1,
    "satFat": 0.03,
    "carbs": 5.8,
    "sugars": 3.2,
    "sodium": 18
  },
  "Domatinia": {
    "fiber": 1.2,
    "protein": 0.9,
    "potassium": 237,
    "magnesium": 11,
    "calcium": 10,
    "iron": 0.27,
    "vitC": 13.7,
    "vitA": 42,
    "vitB12": 0,
    "calories": 18,
    "fat": 0.2,
    "satFat": 0.03,
    "carbs": 3.9,
    "sugars": 2.6,
    "sodium": 5
  },
  "Banana": {
    "fiber": 2.6,
    "protein": 1.1,
    "potassium": 358,
    "magnesium": 27,
    "calcium": 5,
    "iron": 0.26,
    "vitC": 8.7,
    "vitA": 3,
    "vitB12": 0,
    "calories": 89,
    "fat": 0.3,
    "satFat": 0.11,
    "carbs": 22.8,
    "sugars": 12.2,
    "sodium": 1
  },
  "Mache": {
    "fiber": 1.5,
    "protein": 2,
    "potassium": 459,
    "magnesium": 13,
    "calcium": 38,
    "iron": 2.17,
    "vitC": 38.2,
    "vitA": 350,
    "vitB12": 0,
    "calories": 21,
    "fat": 0.4,
    "satFat": 0.05,
    "carbs": 3.6,
    "sugars": 0.5,
    "sodium": 4
  },
  "Axladi": {
    "fiber": 3.1,
    "protein": 0.36,
    "potassium": 116,
    "magnesium": 7,
    "calcium": 9,
    "iron": 0.18,
    "vitC": 4.3,
    "vitA": 1,
    "vitB12": 0,
    "calories": 57,
    "fat": 0.1,
    "satFat": 0.02,
    "carbs": 15.2,
    "sugars": 9.8,
    "sodium": 1
  },
  "Stafylia Lefka": {
    "fiber": 0.9,
    "protein": 0.72,
    "potassium": 191,
    "magnesium": 7,
    "calcium": 10,
    "iron": 0.36,
    "vitC": 3.2,
    "vitA": 3,
    "vitB12": 0,
    "calories": 69,
    "fat": 0.2,
    "satFat": 0.05,
    "carbs": 18.1,
    "sugars": 15.5,
    "sodium": 2
  },
  "Laxanika": {
    "fiber": 2.6,
    "protein": 2.2,
    "potassium": 280,
    "magnesium": 20,
    "calcium": 45,
    "iron": 0.8,
    "vitC": 45,
    "vitA": 120,
    "vitB12": 0,
    "calories": 42,
    "fat": 0.4,
    "satFat": 0.07,
    "carbs": 8.5,
    "sugars": 3.5,
    "sodium": 35
  },
  "Orange": {
    "fiber": 2.4,
    "protein": 0.9,
    "potassium": 181,
    "magnesium": 10,
    "calcium": 40,
    "iron": 0.1,
    "vitC": 53.2,
    "vitA": 11,
    "vitB12": 0,
    "calories": 47,
    "fat": 0.1,
    "satFat": 0.02,
    "carbs": 11.8,
    "sugars": 9.4,
    "sodium": 0
  },
  "Lemon": {
    "fiber": 2.8,
    "protein": 1.1,
    "potassium": 138,
    "magnesium": 8,
    "calcium": 26,
    "iron": 0.6,
    "vitC": 53,
    "vitA": 1,
    "vitB12": 0,
    "calories": 29,
    "fat": 0.3,
    "satFat": 0.04,
    "carbs": 9.3,
    "sugars": 2.5,
    "sodium": 2
  },
  "Arakas": {
    "fiber": 5.1,
    "protein": 5.4,
    "potassium": 244,
    "magnesium": 33,
    "calcium": 25,
    "iron": 1.47,
    "vitC": 40,
    "vitA": 38,
    "vitB12": 0,
    "calories": 81,
    "fat": 0.4,
    "satFat": 0.07,
    "carbs": 14.5,
    "sugars": 5.7,
    "sodium": 5
  },
  "Karoto": {
    "fiber": 2.8,
    "protein": 0.9,
    "potassium": 320,
    "magnesium": 12,
    "calcium": 33,
    "iron": 0.3,
    "vitC": 5.9,
    "vitA": 835,
    "vitB12": 0,
    "calories": 41,
    "fat": 0.2,
    "satFat": 0.04,
    "carbs": 9.6,
    "sugars": 4.7,
    "sodium": 69
  },
  "Fasolia": {
    "fiber": 6.4,
    "protein": 8.7,
    "potassium": 403,
    "magnesium": 55,
    "calcium": 28,
    "iron": 2.09,
    "vitC": 1.2,
    "vitA": 0,
    "vitB12": 0,
    "calories": 127,
    "fat": 0.5,
    "satFat": 0.12,
    "carbs": 22.8,
    "sugars": 0.3,
    "sodium": 2
  },
  "Skordo": {
    "fiber": 2.1,
    "protein": 6.4,
    "potassium": 401,
    "magnesium": 25,
    "calcium": 181,
    "iron": 1.7,
    "vitC": 31.2,
    "vitA": 0,
    "vitB12": 0,
    "calories": 149,
    "fat": 0.5,
    "satFat": 0.09,
    "carbs": 33.1,
    "sugars": 1,
    "sodium": 17
  },
  "Fasolakia": {
    "fiber": 2.7,
    "protein": 1.8,
    "potassium": 211,
    "magnesium": 25,
    "calcium": 37,
    "iron": 1.03,
    "vitC": 12.2,
    "vitA": 35,
    "vitB12": 0,
    "calories": 31,
    "fat": 0.2,
    "satFat": 0.05,
    "carbs": 7,
    "sugars": 3.3,
    "sodium": 6
  },
  "Fakies": {
    "fiber": 7.9,
    "protein": 9,
    "potassium": 369,
    "magnesium": 36,
    "calcium": 19,
    "iron": 3.33,
    "vitC": 1.5,
    "vitA": 0,
    "vitB12": 0,
    "calories": 116,
    "fat": 0.4,
    "satFat": 0.05,
    "carbs": 20.1,
    "sugars": 1.8,
    "sodium": 2
  },
  "Poltos": {
    "fiber": 4.1,
    "protein": 1.6,
    "potassium": 907,
    "magnesium": 24,
    "calcium": 18,
    "iron": 1.88,
    "vitC": 21.9,
    "vitA": 110,
    "vitB12": 0,
    "calories": 82,
    "fat": 0.5,
    "satFat": 0.07,
    "carbs": 18.9,
    "sugars": 12.2,
    "sodium": 59
  },
  "Rigani": {
    "fiber": 42.5,
    "protein": 9,
    "potassium": 1260,
    "magnesium": 270,
    "calcium": 1576,
    "iron": 36.8,
    "vitC": 2.3,
    "vitA": 85,
    "vitB12": 0,
    "calories": 265,
    "fat": 4.3,
    "satFat": 1.55,
    "carbs": 68.9,
    "sugars": 4.1,
    "sodium": 25
  },
  "Pop Corn": {
    "fiber": 14.5,
    "protein": 12.9,
    "potassium": 314,
    "magnesium": 133,
    "calcium": 7,
    "iron": 3.19,
    "vitC": 0,
    "vitA": 8,
    "vitB12": 0,
    "calories": 375,
    "fat": 4.3,
    "satFat": 0.6,
    "carbs": 74.3,
    "sugars": 0.9,
    "sodium": 7
  },
  "Persil": {
    "fiber": 33.1,
    "protein": 29.5,
    "potassium": 554,
    "magnesium": 372,
    "calcium": 589,
    "iron": 38.6,
    "vitC": 133,
    "vitA": 421,
    "vitB12": 0,
    "calories": 292,
    "fat": 5.5,
    "satFat": 1.38,
    "carbs": 50.6,
    "sugars": 7.3,
    "sodium": 452
  },
  "Kotopoulo": {
    "fiber": 0,
    "protein": 27,
    "potassium": 256,
    "magnesium": 29,
    "calcium": 15,
    "iron": 0.9,
    "vitC": 0,
    "vitA": 16,
    "vitB12": 0.3,
    "calories": 165,
    "fat": 3.6,
    "satFat": 1.01,
    "carbs": 0,
    "sugars": 0,
    "sodium": 74
  }
};

const QUANTITY_COLUMNS = [
  { key: "name", label: "Product Name" },
  { key: "qty", label: "Unit" },
  { key: "grams", label: "Base Qty (g)" },
  { key: "monthlyTotal", label: "Monthly Total" },
  { key: "monthlyQtyGrams", label: "Monthly Qty (g)" },
  { key: "nutri", label: "Nutri" },
  { key: "health", label: "Health" },
  { key: "monthlyImpact", label: "Impact" }
];

const WEEKLY_TARGETS = {
  fiber: 175,
  protein: 392,
  potassium: 24500,
  magnesium: 2450,
  calcium: 7000,
  iron: 77,
  vitC: 700,
  vitA: 5250,
  vitB12: 28
};

const WEEKLY_GUARDRAILS = {
  calories: 14000,
  fat: 490,
  satFat: 154,
  carbs: 1820,
  sugars: 630,
  sodium: 14000
};

let mealPlanEntries = loadMealPlanEntries();
let selectedFoodName = FOODS.length ? FOODS[0].name : null;

function loadMealPlanEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_err) {
    return [];
  }
}

function saveMealPlanEntries() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mealPlanEntries));
  } catch (_err) {
    // Ignore storage quota issues in restricted contexts
  }
}

function normalizeName(name) {
  return String(name || "").trim().toLowerCase();
}

// Returns logged MealPlan entries and monthly totals for a single food.
// If nothing is logged in MealPlan for this food, totals are 0.
function getFoodMealPlanSummary(food) {
  const target = normalizeName(food.name);
  const entries = mealPlanEntries.filter(
    (entry) => normalizeName(entry.foodName) === target
  );

  const monthlyTotal = entries.reduce(
    (sum, entry) => sum + (Number(entry.units) || 0),
    0
  );
  const baseGrams = Number(food.grams) || 0;
  const monthlyQtyGrams = monthlyTotal * baseGrams;
  // Scale base impact per serving (impact / freq when freq > 0, else 0) by monthlyTotal
  const perServingImpact =
    food.freq && Number(food.freq) > 0
      ? Number(food.impact || 0) / Number(food.freq)
      : 0;
  const monthlyImpact = monthlyTotal * perServingImpact;

  return {
    entries,
    loggedCount: entries.length,
    monthlyTotal,
    monthlyQtyGrams,
    monthlyImpact
  };
}

function computeMonthlyNutrientsForFood(food, monthlyQtyGrams) {
  const per100 = NUTRIENT_LOOKUP_PER_100G[food.name];
  if (!per100 || monthlyQtyGrams <= 0) {
    return {
      fiber: 0,
      protein: 0,
      potassium: 0,
      magnesium: 0,
      calcium: 0,
      iron: 0,
      vitC: 0,
      vitA: 0,
      vitB12: 0,
      calories: 0,
      fat: 0,
      satFat: 0,
      carbs: 0,
      sugars: 0,
      sodium: 0
    };
  }
  const factor = monthlyQtyGrams / 100;
  const result = {};
  for (const [k, v] of Object.entries(per100)) {
    result[k] = (Number(v) || 0) * factor;
  }
  return result;
}

// Computes dashboard KPIs strictly from MealPlan entries.
// When MealPlan has NO entries at all, all KPIs return EMPTY_KPI ("—").
function computeDashboardKpis() {
  const hasAnyMealPlanData = mealPlanEntries.length > 0;
  if (!hasAnyMealPlanData) {
    return {
      hasData: false,
      servingsPerDay: EMPTY_KPI,
      foodQualityScore: EMPTY_KPI,
      nutrientCompleteness: EMPTY_KPI,
      guardrailScore: EMPTY_KPI,
      overallHealthScore: EMPTY_KPI
    };
  }

  const totalUnits = mealPlanEntries.reduce(
    (sum, item) => sum + (Number(item.units) || 0),
    0
  );
  // 4-week MealPlan -> 28 days per month
  const servingsPerDay = totalUnits / 28;

  let weightedHealthSum = 0;
  let totalGrams = 0;
  const totals = {
    fiber: 0,
    protein: 0,
    potassium: 0,
    magnesium: 0,
    calcium: 0,
    iron: 0,
    vitC: 0,
    vitA: 0,
    vitB12: 0,
    calories: 0,
    fat: 0,
    satFat: 0,
    carbs: 0,
    sugars: 0,
    sodium: 0
  };

  FOODS.forEach((food) => {
    const summary = getFoodMealPlanSummary(food);
    if (summary.monthlyQtyGrams > 0) {
      totalGrams += summary.monthlyQtyGrams;
      weightedHealthSum += (Number(food.health) || 0) * summary.monthlyQtyGrams;
      const foodNutrients = computeMonthlyNutrientsForFood(food, summary.monthlyQtyGrams);
      for (const key of Object.keys(totals)) {
        totals[key] += foodNutrients[key] || 0;
      }
    }
  });

  const foodQualityScore =
    totalGrams > 0 ? weightedHealthSum / totalGrams : 0;

  // Compare 4-week totals against 4x weekly targets
  const nutrientKeys = Object.keys(WEEKLY_TARGETS);
  const cappedRatios = nutrientKeys.map((key) => {
    const target4w = WEEKLY_TARGETS[key] * 4;
    if (!target4w) return 0;
    return Math.min(1, totals[key] / target4w);
  });
  const nutrientCompleteness =
    (cappedRatios.reduce((a, b) => a + b, 0) / nutrientKeys.length) * 100;

  // Guardrail adherence against 4x weekly guardrails
  const guardrailKeys = Object.keys(WEEKLY_GUARDRAILS);
  const guardrailRatios = guardrailKeys.map((key) => {
    const limit4w = WEEKLY_GUARDRAILS[key] * 4;
    if (!limit4w) return 1;
    const ratio = totals[key] / limit4w;
    return ratio <= 1 ? 100 : Math.max(0, (2 - ratio) * 100);
  });
  const guardrailScore =
    guardrailRatios.reduce((a, b) => a + b, 0) / guardrailKeys.length;

  const overallHealthScore =
    foodQualityScore * 0.4 + nutrientCompleteness * 0.35 + guardrailScore * 0.25;

  return {
    hasData: true,
    servingsPerDay: servingsPerDay.toFixed(2),
    foodQualityScore: foodQualityScore.toFixed(1),
    nutrientCompleteness: nutrientCompleteness.toFixed(1),
    guardrailScore: guardrailScore.toFixed(1),
    overallHealthScore: overallHealthScore.toFixed(1)
  };
}

function formatNumber(val, decimals = 1) {
  const num = Number(val) || 0;
  if (Math.abs(num) < 1e-9) return "0";
  return num.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals
  });
}

function renderKpis() {
  const kpis = computeDashboardKpis();
  document.getElementById("kpi-servings-day").textContent = kpis.servingsPerDay;
  document.getElementById("kpi-food-quality").textContent = kpis.foodQualityScore;
  document.getElementById("kpi-nutrient-completeness").textContent = kpis.nutrientCompleteness;
  document.getElementById("kpi-guardrail").textContent = kpis.guardrailScore;
  document.getElementById("kpi-overall-health").textContent = kpis.overallHealthScore;
}

function renderFoodsTable() {
  const tbody = document.getElementById("foods-table-body");
  const searchTerm = normalizeName(document.getElementById("food-search").value);
  const nutriFilter = document.getElementById("nutri-filter").value;

  const filtered = FOODS.filter((food) => {
    const matchesSearch = !searchTerm || normalizeName(food.name).includes(searchTerm);
    const matchesNutri = nutriFilter === "ALL" || food.nutri === nutriFilter;
    return matchesSearch && matchesNutri;
  });

  tbody.innerHTML = "";

  filtered.forEach((food) => {
    const summary = getFoodMealPlanSummary(food);
    const tr = document.createElement("tr");
    if (food.name === selectedFoodName) {
      tr.classList.add("selected");
    }

    tr.innerHTML = `
      <td><strong>${escapeHtml(food.name)}</strong></td>
      <td>${escapeHtml(food.qty)}</td>
      <td class="num">${formatNumber(food.grams, 2)}</td>
      <td class="num">${formatNumber(summary.monthlyTotal, 2)}x</td>
      <td class="num">${formatNumber(summary.monthlyQtyGrams, 1)}g</td>
      <td><span class="badge badge-${String(food.nutri || "").toLowerCase()}">${escapeHtml(food.nutri)}</span></td>
      <td class="num">${formatNumber(food.health, 1)}</td>
      <td class="num">${formatNumber(summary.monthlyImpact, 1)}</td>
    `;

    tr.addEventListener("click", () => {
      selectedFoodName = food.name;
      renderFoodsTable();
      renderFoodDetail();
    });

    tbody.appendChild(tr);
  });
}

function renderFoodDetail() {
  const emptyEl = document.getElementById("detail-empty-state");
  const contentEl = document.getElementById("detail-content");
  const food = FOODS.find((f) => f.name === selectedFoodName);

  if (!food) {
    emptyEl.classList.remove("hidden");
    contentEl.classList.add("hidden");
    document.getElementById("detail-food-name").textContent = "Select a food";
    document.getElementById("detail-nutri-badge").textContent = "—";
    return;
  }

  emptyEl.classList.add("hidden");
  contentEl.classList.remove("hidden");

  const summary = getFoodMealPlanSummary(food);
  document.getElementById("detail-food-name").textContent = food.name;

  const badge = document.getElementById("detail-nutri-badge");
  badge.textContent = food.nutri || "—";
  badge.className = `badge badge-${String(food.nutri || "").toLowerCase()}`;

  document.getElementById("detail-base-qty").textContent = `${formatNumber(food.grams, 2)}g`;
  document.getElementById("detail-logged-entries").textContent = String(summary.loggedCount);
  document.getElementById("detail-monthly-total").textContent = `${formatNumber(summary.monthlyTotal, 2)}x`;
  document.getElementById("detail-monthly-qty").textContent = `${formatNumber(summary.monthlyQtyGrams, 1)}g`;
  document.getElementById("detail-entries-count").textContent =
    `${summary.loggedCount} ${summary.loggedCount === 1 ? "entry" : "entries"}`;

  const listEl = document.getElementById("detail-entries-list");
  listEl.innerHTML = "";

  if (summary.entries.length === 0) {
    const li = document.createElement("li");
    li.className = "entry-item";
    li.innerHTML = `<span class="entry-meta">No MealPlan entries logged for ${escapeHtml(food.name)} (0).</span>`;
    listEl.appendChild(li);
  } else {
    summary.entries.forEach((entry) => {
      const li = document.createElement("li");
      li.className = "entry-item";
      const entryGrams = (Number(entry.units) || 0) * (Number(food.grams) || 0);
      li.innerHTML = `
        <div>
          <strong>Week ${escapeHtml(entry.week)} · ${escapeHtml(entry.day)} · ${escapeHtml(entry.period)}</strong>
          <div class="entry-meta">${formatNumber(entry.units, 2)} units (${formatNumber(entryGrams, 1)}g)</div>
        </div>
        <button type="button" class="btn-delete" data-id="${escapeHtml(entry.id)}">Remove</button>
      `;
      li.querySelector(".btn-delete").addEventListener("click", () => {
        mealPlanEntries = mealPlanEntries.filter((e) => e.id !== entry.id);
        saveMealPlanEntries();
        renderAll();
      });
      listEl.appendChild(li);
    });
  }

  const nutrients = computeMonthlyNutrientsForFood(food, summary.monthlyQtyGrams);
  const gridEl = document.getElementById("detail-nutrients-grid");
  const nutrientRows = [
    ["Calories", `${formatNumber(nutrients.calories, 1)} kcal`],
    ["Protein", `${formatNumber(nutrients.protein, 1)} g`],
    ["Fiber", `${formatNumber(nutrients.fiber, 1)} g`],
    ["Carbs", `${formatNumber(nutrients.carbs, 1)} g`],
    ["Sugars", `${formatNumber(nutrients.sugars, 1)} g`],
    ["Total Fat", `${formatNumber(nutrients.fat, 1)} g`],
    ["Sat. Fat", `${formatNumber(nutrients.satFat, 1)} g`],
    ["Potassium", `${formatNumber(nutrients.potassium, 0)} mg`],
    ["Magnesium", `${formatNumber(nutrients.magnesium, 0)} mg`],
    ["Calcium", `${formatNumber(nutrients.calcium, 0)} mg`],
    ["Iron", `${formatNumber(nutrients.iron, 2)} mg`],
    ["Vitamin C", `${formatNumber(nutrients.vitC, 1)} mg`],
    ["Vitamin A", `${formatNumber(nutrients.vitA, 0)} mcg`],
    ["Vitamin B12", `${formatNumber(nutrients.vitB12, 2)} mcg`],
    ["Sodium", `${formatNumber(nutrients.sodium, 0)} mg`]
  ];

  gridEl.innerHTML = nutrientRows
    .map(
      ([label, val]) =>
        `<div class="nutrient-chip"><span>${escapeHtml(label)}</span><strong>${escapeHtml(val)}</strong></div>`
    )
    .join("");
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderAll() {
  renderKpis();
  renderFoodsTable();
  renderFoodDetail();
}

document.getElementById("log-entry-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!selectedFoodName) return;

  const week = document.getElementById("entry-week").value;
  const day = document.getElementById("entry-day").value;
  const period = document.getElementById("entry-period").value;
  const units = parseFloat(document.getElementById("entry-units").value);

  if (!Number.isFinite(units) || units <= 0) return;

  mealPlanEntries.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    week,
    day,
    period,
    foodName: selectedFoodName,
    units
  });

  saveMealPlanEntries();
  renderAll();
});

document.getElementById("clear-mealplan-btn").addEventListener("click", () => {
  mealPlanEntries = [];
  saveMealPlanEntries();
  renderAll();
});

document.getElementById("reset-demo-btn").addEventListener("click", () => {
  mealPlanEntries = [
    { id: "sample-1", week: "1", day: "Mon", period: "Breakfast", foodName: "Apple", units: 1 },
    { id: "sample-2", week: "1", day: "Tue", period: "Lunch", foodName: "Broccoli", units: 1 },
    { id: "sample-3", week: "2", day: "Wed", period: "Snack", foodName: "Banana", units: 1 }
  ];
  saveMealPlanEntries();
  renderAll();
});

document.getElementById("food-search").addEventListener("input", renderFoodsTable);
document.getElementById("nutri-filter").addEventListener("change", renderFoodsTable);

renderAll();
