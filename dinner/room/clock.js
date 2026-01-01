const DAY = 86400;

export const toClock = (seconds) => {
  const minutes = Math.round((((seconds % DAY) + DAY) % DAY) / 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};

export const fromClock = (text) => {
  const [hours, minutes] = text.split(":").map(Number);
  return hours * 3600 + minutes * 60;
};

export const secondsToday = (date = new Date()) => date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();

export const inMinutes = (seconds) => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
};

export const countdown = (seconds) => {
  const left = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
};