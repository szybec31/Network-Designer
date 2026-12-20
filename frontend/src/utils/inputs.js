// Blokuje znaki "-" i "e" w polach liczbowych (wartości ujemne / notacja wykładnicza).
export const blockNegativeNumberKeys = (e) => {
  if (e.key === "-" || e.key === "e") e.preventDefault();
};
