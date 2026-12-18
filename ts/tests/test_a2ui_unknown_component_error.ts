import { describe, expect, it } from 'vitest';
import { A2uiBuildError, checkScreen, compileScreen } from '../src/ui/a2ui/build';

const SCREEN = `surfaceId: demo
components:
  - id: root
    component: Column
    children: [title, bar]
  - id: title
    component: Text
    text: Hello
  - id: bar
    component: ProgressDonut
    value: 3
`;

describe('A2UI build: unknown component', () => {
  it('test_a2ui_unknown_component_error_names_file_and_line', () => {
    let err: unknown;
    try {
      compileScreen(SCREEN, 'games/demo/ui/demo.yaml');
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(A2uiBuildError);
    const issues = (err as A2uiBuildError).issues;
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ file: 'games/demo/ui/demo.yaml', line: 10, code: 'UNKNOWN_COMPONENT' });
    expect((err as Error).message).toMatch(/^games\/demo\/ui\/demo\.yaml:10: unknown component 'ProgressDonut' \(id 'bar'\)/);
  });

  it('test_a2ui_unknown_component_is_case_sensitive', () => {
    const { issues } = checkScreen(SCREEN.replace('ProgressDonut', 'statbar'), 'x.yaml');
    expect(issues[0].code).toBe('UNKNOWN_COMPONENT');
  });

  it('test_a2ui_unknown_header_key_and_bad_yaml', () => {
    expect(checkScreen('surfaceId: a\ntheme: dark\ncomponents:\n  - {id: root, component: Text, text: x}\n', 'x.yaml').issues)
      .toEqual([{ file: 'x.yaml', line: 2, code: 'SHAPE', message: "unknown key 'theme'" }]);
    const yamlIssue = checkScreen('surfaceId: a\ncomponents: [\n', 'x.yaml').issues[0];
    expect(yamlIssue.code).toBe('YAML');
  });
});
