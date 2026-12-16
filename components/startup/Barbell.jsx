import React, { memo } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import Glint from './Glint';
import PARTS from '../../assets/barbell/parts.json';

/** Rendered by scripts/render-barbell.py, one picture per part. */
const SRC = {
  floor: require('../../assets/barbell/floor.webp'),
  shaft: require('../../assets/barbell/shaft.webp'),
  collarL: require('../../assets/barbell/collarL.webp'),
  collarR: require('../../assets/barbell/collarR.webp'),
  sleeveL: require('../../assets/barbell/sleeveL.webp'),
  sleeveR: require('../../assets/barbell/sleeveR.webp'),
  sleeveR1: require('../../assets/barbell/sleeveR1.webp'),
  sleeveR2: require('../../assets/barbell/sleeveR2.webp'),
  sleeveR3: require('../../assets/barbell/sleeveR3.webp'),
  clipL: require('../../assets/barbell/clipL.webp'),
  clipR: require('../../assets/barbell/clipR.webp'),
  plate1L: require('../../assets/barbell/plate1L.webp'),
  plate1LTint: require('../../assets/barbell/plate1LTint.webp'),
  plate2L: require('../../assets/barbell/plate2L.webp'),
  plate2LTint: require('../../assets/barbell/plate2LTint.webp'),
  plate3L: require('../../assets/barbell/plate3L.webp'),
  plate1R: require('../../assets/barbell/plate1R.webp'),
  plate1RTint: require('../../assets/barbell/plate1RTint.webp'),
  plate2R: require('../../assets/barbell/plate2R.webp'),
  plate2RTint: require('../../assets/barbell/plate2RTint.webp'),
  plate3R: require('../../assets/barbell/plate3R.webp'),
};

/** Height of the picture for a width of 1. */
export const BARBELL_RATIO = PARTS._ratio;

const boxOf = (name, w) => {
  const [x, y, pw, ph] = PARTS[name];
  return { position: 'absolute', left: x * w, top: y * w, width: pw * w, height: ph * w };
};

function Part({ name, w, tint }) {
  return <Image source={SRC[name]} style={boxOf(name, w)} tintColor={tint} contentFit="fill" cachePolicy="memory-disk" transition={0} accessible={false} />;
}

/** Slides along the bar from beyond its end: `at` is 1 out there and 0 once seated. */
function Sliding({ at, side, w, children }) {
  const [dx, dy] = PARTS._axis[side];
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(at.value, [0.55, 1], [1, 0], 'clamp'),
    transform: [{ translateX: at.value * dx * w }, { translateY: at.value * dy * w }],
  }));
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: w, height: w * BARBELL_RATIO }, style]}>{children}</Animated.View>;
}

function Plate({ i, side, at, w, color }) {
  const name = `plate${i}${side}`;
  return (
    <Sliding at={at} side={side} w={w}>
      {SRC[`${name}Tint`] ? <Part name={`${name}Tint`} w={w} tint={color} /> : null}
      <Part name={name} w={w} />
    </Sliding>
  );
}

/**
 * A steel barbell in perspective. `plates` are three shared values (heaviest first) and `clips` one,
 * each 1 = off the bar, 0 = on it; `color` paints the bumper plates; `glint` runs light along the shaft.
 */
function Barbell({ width: w, color, plates, clips, glint }) {
  const shaft = boxOf('shaft', w);
  // Drawn back to front: the far end first, then the shaft, then the end nearest to the viewer.
  return (
    <View style={{ width: w, height: w * BARBELL_RATIO }}>
      <Part name="sleeveL" w={w} />
      <Sliding at={clips} side="L" w={w}><Part name="clipL" w={w} /></Sliding>
      {[3, 2, 1].map(i => <Plate key={i} i={i} side="L" at={plates[i - 1]} w={w} color={color} />)}
      <Part name="collarL" w={w} />
      <Part name="shaft" w={w} />
      {glint ? (
        <View style={shaft}>
          <Glint progress={glint} width={shaft.width} height={shaft.height} band={26} opacity={0.6}>
            <Image source={SRC.shaft} tintColor="#ffffff" style={{ width: shaft.width, height: shaft.height }} contentFit="fill" transition={0} accessible={false} />
          </Glint>
        </View>
      ) : null}
      <Part name="collarR" w={w} />
      <Part name="sleeveR" w={w} />
      {[1, 2, 3].map(i => (
        <React.Fragment key={i}>
          <Plate i={i} side="R" at={plates[i - 1]} w={w} color={color} />
          {/* The sleeve again, from this plate outwards: it comes through the hole. */}
          <Part name={`sleeveR${i}`} w={w} />
        </React.Fragment>
      ))}
      <Sliding at={clips} side="R" w={w}><Part name="clipR" w={w} /></Sliding>
    </View>
  );
}

/** The shadow under the plates; stays on the floor while the bar is lifted. */
export function BarbellFloor({ width: w }) {
  return <Image source={SRC.floor} style={{ width: w, height: w * BARBELL_RATIO }} contentFit="fill" cachePolicy="memory-disk" transition={0} accessible={false} />;
}

export default memo(Barbell);
