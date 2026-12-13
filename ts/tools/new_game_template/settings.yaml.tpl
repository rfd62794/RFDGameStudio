# __LABEL__ settings panel: an A2UI screen. Source of truth; `npm run a2ui:build` compiles it to settings.json
# (A2UI 1.0, rfd-studio catalog). Copy this file to add more screens (menu, end card); add components from
# ts/src/ui/a2ui/catalog/rfd-studio.catalog.json.
surfaceId: settings
targets: [web, canvas]
dataModel:
  settings:
    sound: true
    volume: 80
components:
  - id: root
    component: Modal
    trigger: openSettings
    content: panel
    '@metadata':
      extensions:
        rfd:
          dismiss: close
  - id: openSettings
    component: Button
    child: openSettingsLabel
    action:
      event:
        name: open
  - id: openSettingsLabel
    component: Text
    text: Settings
  - id: panel
    component: Panel
    title: Settings
    child: fields
  - id: fields
    component: Column
    children: [sound, volume, footer]
  - id: sound
    component: CheckBox
    label: Sound
    value: {'@path': /settings/sound}
  - id: volume
    component: Slider
    label: Volume
    min: 0
    max: 100
    steps: 100
    value: {'@path': /settings/volume}
  - id: footer
    component: Row
    justify: end
    children: [close]
  - id: close
    component: Button
    variant: primary
    child: closeLabel
    action:
      event:
        name: close
  - id: closeLabel
    component: Text
    text: Close
