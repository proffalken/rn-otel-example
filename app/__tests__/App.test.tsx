/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

test('renders with telemetry off and no native agent when nothing is configured', async () => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(<App />);
  });
  const text = JSON.stringify(tree.toJSON());
  expect(text).toContain('off (no endpoint)');
  expect(text).toContain('none (native agent not running)');
});
