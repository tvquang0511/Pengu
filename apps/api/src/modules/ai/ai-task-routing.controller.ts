import { Body, Controller, Delete, Get, Param, Put } from "@nestjs/common";
import {
  AiTaskRoutingService,
  type UpsertTaskRouteInput,
} from "./ai-task-routing.service.js";

@Controller("ai/routing")
export class AiTaskRoutingController {
  constructor(private readonly routing: AiTaskRoutingService) {}

  @Get()
  getRouting() {
    return this.routing.listRoutingOverview("default");
  }

  @Put()
  saveRouting(@Body() body: { routes: UpsertTaskRouteInput[] }) {
    return this.routing.saveRoutes(body?.routes ?? [], "default");
  }

  @Delete(":taskKey")
  resetRoute(@Param("taskKey") taskKey: string) {
    return this.routing.resetRoute(taskKey, "default");
  }
}
