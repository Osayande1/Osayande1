/**
 * Solar position (NOAA approximation, ±0.01°) for the project's real
 * location and time. The shaded renderer places its sun from this, so
 * the light in a render is the light at the site, not a fixed studio
 * lamp. Azimuth is measured clockwise from north; altitude is above the
 * horizon (negative at night).
 */

export type SolarPosition = {
  /** Degrees above the horizon. Negative when the sun is down. */
  altitudeDeg: number;
  /** Degrees clockwise from north. */
  azimuthDeg: number;
  /** Unit vector of the direction TO the sun: x east, y north, z up. */
  sunVector: { x: number; y: number; z: number };
  isDaylight: boolean;
};

export function solarPosition(latitude: number, longitude: number, when: Date): SolarPosition {
  const rad = (d: number) => (d * Math.PI) / 180;
  const deg = (r: number) => (r * 180) / Math.PI;
  const julianDay = when.getTime() / 86400000 + 2440587.5;
  const julianCentury = (julianDay - 2451545) / 36525;
  const geomMeanLongSun = (280.46646 + julianCentury * (36000.76983 + julianCentury * 0.0003032)) % 360;
  const geomMeanAnomSun = 357.52911 + julianCentury * (35999.05029 - 0.0001537 * julianCentury);
  const eccentEarthOrbit = 0.016708634 - julianCentury * (0.000042037 + 0.0000001267 * julianCentury);
  const sunEqOfCtr = Math.sin(rad(geomMeanAnomSun)) * (1.914602 - julianCentury * (0.004817 + 0.000014 * julianCentury))
    + Math.sin(rad(2 * geomMeanAnomSun)) * (0.019993 - 0.000101 * julianCentury)
    + Math.sin(rad(3 * geomMeanAnomSun)) * 0.000289;
  const sunTrueLong = geomMeanLongSun + sunEqOfCtr;
  const sunAppLong = sunTrueLong - 0.00569 - 0.00478 * Math.sin(rad(125.04 - 1934.136 * julianCentury));
  const meanObliqEcliptic = 23 + (26 + (21.448 - julianCentury * (46.815 + julianCentury * (0.00059 - julianCentury * 0.001813))) / 60) / 60;
  const obliqCorr = meanObliqEcliptic + 0.00256 * Math.cos(rad(125.04 - 1934.136 * julianCentury));
  const sunDeclin = deg(Math.asin(Math.sin(rad(obliqCorr)) * Math.sin(rad(sunAppLong))));
  const varY = Math.tan(rad(obliqCorr / 2)) ** 2;
  const eqOfTime = 4 * deg(
    varY * Math.sin(2 * rad(geomMeanLongSun))
    - 2 * eccentEarthOrbit * Math.sin(rad(geomMeanAnomSun))
    + 4 * eccentEarthOrbit * varY * Math.sin(rad(geomMeanAnomSun)) * Math.cos(2 * rad(geomMeanLongSun))
    - 0.5 * varY * varY * Math.sin(4 * rad(geomMeanLongSun))
    - 1.25 * eccentEarthOrbit * eccentEarthOrbit * Math.sin(2 * rad(geomMeanAnomSun)),
  );
  const minutes = when.getUTCHours() * 60 + when.getUTCMinutes() + when.getUTCSeconds() / 60;
  // UTC-based: the project timezone does not enter the astronomy — the
  // instant is absolute, and longitude carries the local solar time.
  const trueSolarTime = ((minutes + eqOfTime + 4 * longitude) % 1440 + 1440) % 1440;
  const hourAngle = trueSolarTime / 4 < 0 ? trueSolarTime / 4 + 180 : trueSolarTime / 4 - 180;
  const cosZenith = Math.sin(rad(latitude)) * Math.sin(rad(sunDeclin))
    + Math.cos(rad(latitude)) * Math.cos(rad(sunDeclin)) * Math.cos(rad(hourAngle));
  const zenith = deg(Math.acos(Math.min(1, Math.max(-1, cosZenith))));
  const altitudeDeg = 90 - zenith;
  const azimuthDeg = (() => {
    const az = deg(Math.atan2(
      Math.sin(rad(hourAngle)),
      Math.cos(rad(hourAngle)) * Math.sin(rad(latitude)) - Math.tan(rad(sunDeclin)) * Math.cos(rad(latitude)),
    )) + 180;
    return ((az % 360) + 360) % 360;
  })();
  const altR = rad(altitudeDeg), azR = rad(azimuthDeg);
  const sunVector = {
    x: Math.cos(altR) * Math.sin(azR),
    y: Math.cos(altR) * Math.cos(azR),
    z: Math.sin(altR),
  };
  return { altitudeDeg, azimuthDeg, sunVector, isDaylight: altitudeDeg > 0 };
}

/** Plain-language sun description for a panel label. */
export function sunLabel(pos: SolarPosition): string {
  if (!pos.isDaylight) return "Sun is below the horizon — night render uses a low ambient light, not a fake sun.";
  const dir = pos.azimuthDeg < 22.5 || pos.azimuthDeg >= 337.5 ? "north"
    : pos.azimuthDeg < 67.5 ? "north-east"
    : pos.azimuthDeg < 112.5 ? "east"
    : pos.azimuthDeg < 157.5 ? "south-east"
    : pos.azimuthDeg < 202.5 ? "south"
    : pos.azimuthDeg < 247.5 ? "south-west"
    : pos.azimuthDeg < 292.5 ? "west"
    : "north-west";
  return `Sun ${pos.altitudeDeg.toFixed(0)}° up, ${dir} (azimuth ${pos.azimuthDeg.toFixed(0)}°)`;
}
