// Generated from design-system-new/opencourier/tokens.json by design-system-build/build.js in the workspace root. Do not edit.
// The grey map (spec 0082): Google's style rules, so Android only. iPhones show Apple's map, which has no such rules.
import type { MapStyleElement } from 'react-native-maps';
import { color } from './theme';

export const mapStyle: MapStyleElement[] = [
  {
    featureType: 'all',
    elementType: 'geometry',
    stylers: [
      {
        color: color['map-ground'],
      },
    ],
  },
  {
    featureType: 'all',
    elementType: 'labels.text.fill',
    stylers: [
      {
        color: color['map-label'],
      },
    ],
  },
  {
    featureType: 'all',
    elementType: 'labels.text.stroke',
    stylers: [
      {
        color: color['map-halo'],
      },
    ],
  },
  {
    featureType: 'poi',
    elementType: 'labels',
    stylers: [
      {
        visibility: 'off',
      },
    ],
  },
  {
    featureType: 'transit',
    elementType: 'all',
    stylers: [
      {
        visibility: 'off',
      },
    ],
  },
  {
    featureType: 'road',
    elementType: 'labels.icon',
    stylers: [
      {
        visibility: 'off',
      },
    ],
  },
  {
    featureType: 'poi.park',
    elementType: 'geometry',
    stylers: [
      {
        color: color['map-park'],
      },
    ],
  },
  {
    featureType: 'road',
    elementType: 'geometry.fill',
    stylers: [
      {
        color: color['map-road'],
      },
    ],
  },
  {
    featureType: 'road',
    elementType: 'geometry.stroke',
    stylers: [
      {
        color: color['map-line'],
      },
    ],
  },
  {
    featureType: 'water',
    elementType: 'geometry',
    stylers: [
      {
        color: color['map-line'],
      },
    ],
  },
];
