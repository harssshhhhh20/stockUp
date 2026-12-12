const sheet = document.querySelector("#preview-sheet");
const title = document.querySelector("#sheet-title");
const content = document.querySelector("#sheet-content");
const basket = document.querySelector("#basket-content");
const range = document.querySelector("#search-range");
const drafts = new Map();

const notes = {
  area: ["Choose your pickup area", "In StockUp, you can use your current location, search an address, place a pin, or choose a saved area. This preview does not request location."],
  updates: ["Updates", "Shop replies, reservation updates and pickup reminders appear here."],
  lists: ["Your lists", "Track requests, compare shop replies, and reuse a previous list here."],
  orders: ["Your orders", "Find active reservations, pickup details, and previous orders here."],
  account: ["Your account", "Your profile and account options are available here in the app."],
};

function showNote(heading, message) {
  title.textContent = heading;
  const paragraph = document.createElement("p");
  paragraph.textContent = message;
  content.replaceChildren(paragraph);
}

function showBasket(category) {
  title.textContent = category;
  content.replaceChildren(basket.content.cloneNode(true));
  const items = drafts.get(category) ?? [];
  drafts.set(category, items);
  const list = content.querySelector(".draft-items");
  const form = content.querySelector("form");
  const input = form.elements.namedItem("item");
  function addRow(item) {
    const row = document.createElement("li");
    row.textContent = item;
    list.append(row);
  }
  items.forEach(addRow);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const item = input.value.trim();
    if (!item) return;
    items.push(item);
    addRow(item);
    form.reset();
    input.focus();
  });
}

document.querySelectorAll("[data-open]").forEach(button => {
  button.addEventListener("click", () => {
    const view = button.dataset.open;
    if (view === "basket") {
      showBasket(button.dataset.category ?? "Grocery basket");
    } else if (view === "map") {
      showNote("Nearby map", `Choose a pickup area to see shop pins and the ${range.value} search circle.`);
    } else {
      showNote(...notes[view]);
    }
    sheet.showModal();
  });
});
document.querySelector("#home-tab").addEventListener("click", () => window.scrollTo(0, 0));
