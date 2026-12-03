import { errorResponse, jsonResponse, readBookingRequest } from "@/lib/server/api";
import { showingService } from "@/lib/server/showing-service";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(): Promise<Response> {
  try {
    const showings = await showingService.list();
    return jsonResponse({ showings });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const { showing, created } = await showingService.save(await readBookingRequest(request));
    return jsonResponse({ showing }, created ? 201 : 200);
  } catch (error) {
    return errorResponse(error);
  }
}
