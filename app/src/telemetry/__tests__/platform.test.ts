import { deviceInfoFromPlatform } from '../platform';

describe('deviceInfoFromPlatform', () => {
  it("maps React Native's own Android Platform values, with no extra package", () => {
    const info = deviceInfoFromPlatform({
      OS: 'android',
      Version: 36,
      constants: {
        Manufacturer: 'Google',
        Model: 'Pixel 9',
        Release: '16',
        Fingerprint: 'google/tokay/tokay:16/BP2A.250605.031/1:user/release-keys',
      },
    });
    expect(info).toEqual({
      manufacturer: 'Google',
      modelName: 'Pixel 9',
      modelId: 'Pixel 9',
      osName: null,
      osVersion: '16',
      platformApiLevel: 36,
      osBuildId: null,
    });
  });

  it('never copies the build fingerprint, which identifies the exact build', () => {
    const info = deviceInfoFromPlatform({
      OS: 'android',
      Version: 36,
      constants: { Fingerprint: 'x/y/z', Serial: 'abc' },
    });
    expect(JSON.stringify(info)).not.toContain('x/y/z');
    expect(JSON.stringify(info)).not.toContain('abc');
  });

  it('returns nulls off Android, where the constants have other names', () => {
    expect(deviceInfoFromPlatform({ OS: 'ios', Version: '18.2', constants: {} })).toEqual({
      manufacturer: null,
      modelName: null,
      modelId: null,
      osName: null,
      osVersion: null,
      platformApiLevel: null,
      osBuildId: null,
    });
  });
});
