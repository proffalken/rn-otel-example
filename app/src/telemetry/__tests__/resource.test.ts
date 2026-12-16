import { buildResourceAttributes } from '../resource';

describe('buildResourceAttributes', () => {
  const device = {
    manufacturer: 'Google',
    modelName: 'Pixel 9',
    modelId: null,
    // Seen on a Xiaomi running HyperOS: expo-device returns the build fingerprint.
    osName: 'Redmi/sapphiren_eea/sapphiren:15/AQ3A.240829.003/OS2.0.214.0.VNHEUXM:user/release-keys',
    osVersion: '16',
    platformApiLevel: 36,
    osBuildId: 'BP2A.250605.031',
    deviceName: "Sam's phone",
  };
  const app = { nativeApplicationVersion: '0.1.0', nativeBuildVersion: '7', applicationId: 'com.example.rnotel' };

  it('maps device and app details onto the same keys and values as the native agent', () => {
    expect(buildResourceAttributes(device, app)).toEqual({
      'device.manufacturer': 'Google',
      'device.model.name': 'Pixel 9',
      'device.model.identifier': 'Pixel 9',
      'android.os.api_level': '36',
      'os.type': 'linux',
      'os.name': 'Android',
      'os.version': '16',
      'os.build_id': 'BP2A.250605.031',
      'app.build_id': '7',
    });
  });

  it('never includes the user-chosen device name (personal data)', () => {
    const attrs = buildResourceAttributes(device, app);
    expect(Object.values(attrs)).not.toContain("Sam's phone");
  });

  it('omits values the platform does not provide', () => {
    const attrs = buildResourceAttributes(
      { ...device, manufacturer: null, osBuildId: null },
      { ...app, nativeBuildVersion: null },
    );
    expect(attrs).not.toHaveProperty('device.manufacturer');
    expect(attrs).not.toHaveProperty('os.build_id');
    expect(attrs).not.toHaveProperty('app.build_id');
  });
});
