import { z } from "zod";

export const CITY_IDS = [
  "toronto",
  "brampton",
  "mississauga",
  "vaughan",
  "oakville",
  "milton",
] as const;

export const citySchema = z.enum(CITY_IDS);
export type CityId = z.infer<typeof citySchema>;

type City = {
  id: CityId;
  name: string;
  latitude: number;
  longitude: number;
};

export const CITIES = {
  toronto: { id: "toronto", name: "Toronto", latitude: 43.6532, longitude: -79.3832 },
  brampton: { id: "brampton", name: "Brampton", latitude: 43.7315, longitude: -79.7624 },
  mississauga: { id: "mississauga", name: "Mississauga", latitude: 43.5890, longitude: -79.6441 },
  vaughan: { id: "vaughan", name: "Vaughan", latitude: 43.8563, longitude: -79.5085 },
  oakville: { id: "oakville", name: "Oakville", latitude: 43.4675, longitude: -79.6877 },
  milton: { id: "milton", name: "Milton", latitude: 43.5183, longitude: -79.8774 },
} as const satisfies { [Id in CityId]: City & { id: Id } };
