import { webeyeMapUrl, webeyeUrl } from './webeye';

const PHILIPPINES = 'center=122%3B12.5&zoom=6';

describe('webeye', () => {
  it('opens on the Philippines when nothing is followed', () => {
    expect(webeyeMapUrl(null)).toBe(`https://webeye.ivao.aero/map?${PHILIPPINES}`);
    expect(webeyeUrl({ callsign: '', atcId: null })).toBe(`https://webeye.ivao.aero/?${PHILIPPINES}`);
  });

  it('centres the map on a position, longitude first', () => {
    expect(webeyeMapUrl({ latitude: 14.5, longitude: 121.02 })).toBe(
      'https://webeye.ivao.aero/map?center=121.02%3B14.5&zoom=8',
    );
  });

  it('follows a pilot by callsign and a controller by session id on the full website', () => {
    expect(webeyeUrl({ callsign: 'PAL123' })).toBe('https://webeye.ivao.aero/?callsign=PAL123');
    expect(webeyeUrl({ atcId: '61234567' })).toBe('https://webeye.ivao.aero/?atcId=61234567');
  });

  it('keeps a value from the address inside its own parameter', () => {
    expect(webeyeUrl({ callsign: 'A&zoom=1#x' })).toBe('https://webeye.ivao.aero/?callsign=A%26zoom%3D1%23x');
    expect(webeyeUrl({ atcId: '12abc' })).toBe(`https://webeye.ivao.aero/?${PHILIPPINES}`);
  });
});
