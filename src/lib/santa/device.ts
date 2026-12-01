// Cookie d'appareil des liens personnels du Secret Santa : un identifiant aléatoire, sans
// lien avec la personne. Posé par le proxy, lu par le traceur d'accès (server/santa/trace.ts).
export const DEVICE_COOKIE = "envies_appareil";
export const DEVICE_MAX_AGE = 400 * 24 * 60 * 60;
export const DEVICE_PATTERN = /^[a-f0-9-]{36}$/;
