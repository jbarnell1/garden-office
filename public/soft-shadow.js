import { ShaderChunk } from './three.js'

// Sunlight has a width. A cup's shadow is crisp where it touches the desk,
// and a roof beam's shadow is soft by the time it reaches the floor. Look for
// what blocks the light first, then blur by its distance.
const spread = 0.013
const widest = 13

const filter = `
			// Texels on the map for each unit of normalized depth.
			vec2 texel = vec2( 1.0 ) / shadowMapSize;
			float slope = ${(1.6 * spread).toFixed(3)} / shadowRadius;
			float spin = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
			float found = 0.0, depths = 0.0;
			for ( int i = 0; i < 8; i ++ ) {
				float r = ${widest.toFixed(1)} * sqrt( ( float( i ) + 0.5 ) / 8.0 );
				float a = float( i ) * 2.399963 + spin;
				float d = unpackRGBAToDepth( texture2D( shadowMap, shadowCoord.xy + r * texel * vec2( cos( a ), sin( a ) ) ) );
				float blocked = step( d, shadowCoord.z - r * slope );
				found += blocked;
				depths += blocked * d;
			}
			if ( found > 0.0 ) {
				float width = clamp( ( shadowCoord.z - depths / found ) * shadowRadius, 1.3, ${widest.toFixed(1)} );
				float lit = 0.0;
				for ( int i = 0; i < 16; i ++ ) {
					float r = width * sqrt( ( float( i ) + 0.5 ) / 16.0 );
					float a = float( i ) * 2.399963 + spin;
					lit += texture2DCompare( shadowMap, shadowCoord.xy + r * texel * vec2( cos( a ), sin( a ) ), shadowCoord.z - r * slope );
				}
				shadow = lit / 16.0;
			}
`

// Every lit material reads this shared chunk. Replace one branch before the
// first program compiles, and leave Three's own filter if it ever moves.
export function softenShadows() {
  const chunk = ShaderChunk.shadowmap_pars_fragment
  const from = chunk.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )')
  const to = chunk.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )')
  if (from < 0 || to < from || chunk.includes('depths / found')) return
  ShaderChunk.shadowmap_pars_fragment =
    chunk.slice(0, from) + '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )' + filter + '		' + chunk.slice(to)
}

// Fit the filter to the size of a light's map.
export function sunWidth(light) {
  const { left, right, near, far } = light.shadow.camera
  light.shadow.radius = ((far - near) * spread * light.shadow.mapSize.x) / (right - left)
}
