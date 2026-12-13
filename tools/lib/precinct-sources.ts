// Where the precinct data comes from (tools/fetch-precincts.ts), shared with the monthly check for changes (tools/precinct-updates.ts).

/** Maricopa County's public ArcGIS services: the County publishes each redraw of the precincts as a new layer. */
export const COUNTY_SERVICES = 'https://services.arcgis.com/ykpntM6e3tHvzKRJ/arcgis/rest/services';
/** The voting precincts layer in use, effective January 2, 2026. A newer one is named the same way with a later year. */
export const PRECINCT_LAYER = 'Maricopa_County_Voting_Precincts_(2026_)';
export const PRECINCTS = `${COUNTY_SERVICES}/${PRECINCT_LAYER}/FeatureServer/0`;
export const DISTRICTS = `${COUNTY_SERVICES}/Maricopa_County_Voter_Totals_By_Voting_Precinct/FeatureServer/0`;
export const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Legislative/MapServer';
