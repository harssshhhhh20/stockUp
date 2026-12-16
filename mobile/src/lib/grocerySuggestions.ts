const groceries = [
  ["Amul milk", "doodh", "milk"],
  ["Amul butter", "makhan", "butter"],
  ["Amul paneer", "cottage cheese", "paneer"],
  ["Amul curd", "dahi", "yogurt"],
  ["Atta", "wheat flour", "gehun", "aata"],
  ["Basmati rice", "chawal"],
  ["Poha", "flattened rice", "aval"],
  ["Suji", "semolina", "rava"],
  ["Besan", "gram flour", "chickpea flour"],
  ["Toor dal", "arhar", "tuvar", "pigeon pea"],
  ["Moong dal", "mung", "green gram"],
  ["Masoor dal", "red lentils"],
  ["Chana dal", "bengal gram"],
  ["Kabuli chana", "chickpeas", "chole"],
  ["Rajma", "kidney beans"],
  ["Ghee", "clarified butter"],
  ["Mustard oil", "sarson oil"],
  ["Sunflower oil"],
  ["Sugar", "cheeni", "chini"],
  ["Salt", "namak"],
  ["Tea", "chai", "tea leaves"],
  ["Coffee"],
  ["Turmeric powder", "haldi"],
  ["Cumin seeds", "jeera"],
  ["Coriander powder", "dhania", "dhaniya"],
  ["Red chilli powder", "lal mirch", "chili"],
  ["Garam masala"],
  ["Potato", "aloo", "alu"],
  ["Onion", "pyaz", "pyaaz", "kanda"],
  ["Tomato", "tamatar"],
  ["Green chilli", "hari mirch", "chili"],
  ["Coriander leaves", "hara dhania", "cilantro"],
  ["Ginger", "adrak"],
  ["Garlic", "lahsun", "lehsun"],
  ["Lemon", "nimbu"],
  ["Banana", "kela"],
  ["Apple", "seb"],
  ["Eggs", "anda"],
  ["Bread", "pav", "paav"],
  ["Maggi noodles", "instant noodles"],
  ["Parle-G biscuits", "biscuit", "glucose biscuits"],
] as const;

function normalize(value: string) {
  return value.toLowerCase().trim().replace(/[\s-]+/g, " ");
}

export function grocerySuggestions(input: string): string[] {
  const query = normalize(input);
  if (query.length < 2) return [];
  const terms = query.split(" ");

  return groceries.flatMap(([name, ...aliases]) => {
    const label = normalize(name);
    if (label === query) return [];
    if (label.startsWith(query)) return [{ name, rank: 0 }];
    const words = [label, ...aliases].join(" ").split(" ");
    if (terms.every((term) => words.some((word) => word.startsWith(term)))) {
      return [{ name, rank: 1 }];
    }
    return [];
  }).sort((a, b) => a.rank - b.rank).slice(0, 4).map(({ name }) => name);
}
