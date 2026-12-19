import type { AppDefinition } from '../core/app-definition.ts';

/**
 * Shot Director (github.com/clement75000/Shot-Director, public): an MSFS 2020/2024 toolbar add-on
 * to create, play and share camera moves. Its own CI builds the Community package; this installer
 * mirrors the zip of a release and copies the `shot-director` folder into the Community folder.
 */
export const shotDirector: AppDefinition = {
  id: 'shot-director',
  name: 'Shot Director',
  description:
    'Create, play and share camera moves in MSFS 2020 and 2024, from the in-game toolbar, for any aircraft.',
  releases: {
    owner: 'clement75000',
    repo: 'App-Installer',
    indexTag: 'shot-director-index',
    tagPrefix: 'shot-director-',
  },
  build: {
    repo: 'clement75000/Shot-Director',
    branches: { stable: 'main', dev: 'dev' },
    packaging: {
      kind: 'prebuilt-release',
      assetPattern: 'shot-director-*.zip',
      // The build is named <channel>-<commit count>-<sha> like Remote Cockpit's; this version
      // (e.g. 0.1.0-dev.161.ac0048f) is kept in its manifest.json as appVersion. Its Community
      // manifest has the plain 0.1.0 as package_version, and the full one as LastUpdate.
      assetVersion: /^shot-director-(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\.zip$/,
      // The rolling prereleases its CI refreshes on every push to main and dev, so Stable follows
      // main like Remote Cockpit's. Its vX.Y.Z releases are for flightsim.to and GitHub.
      releaseTags: { stable: 'main-build', dev: 'dev-build' },
      packageFolder: 'shot-director',
    },
  },
  launch: {
    kind: 'msfs-community',
    packageFolder: 'shot-director',
    // Its panel imports .sdtake / .sdpack files from Inbox, and saves takes to Exports.
    workFolder: { inbox: 'Inbox', extensions: ['sdtake', 'sdpack'], noun: 'takes' },
  },
  prerequisites: ['community'],
};
