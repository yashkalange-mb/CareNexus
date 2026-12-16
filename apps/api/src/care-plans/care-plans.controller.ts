import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Actor } from '../authorization/roles';
import { CurrentActor } from '../common/http/current-actor.decorator';
import { ApiJoiBody, ApiJoiQuery } from '../common/validation/api-joi-body.decorator';
import { uuidParam } from '../common/validation/common.schemas';
import { joi } from '../common/validation/joi-validation.pipe';
import { meQuery } from '../patients/patients.schemas';
import type { CarePlanStatus } from './care-plan-status';
import {
  AddGoalInput,
  addGoalSchema,
  AddTaskInput,
  addTaskSchema,
  CreatePlanInput,
  createPlanSchema,
  ListPlansQuery,
  listPlansQuery,
  UpdateGoalInput,
  updateGoalSchema,
  UpdatePlanInput,
  updatePlanSchema,
  UpdateTaskInput,
  updateTaskSchema,
} from './care-plans.schemas';
import { CarePlansService } from './care-plans.service';

const LIFECYCLE: Record<string, CarePlanStatus> = {
  activate: 'ACTIVE',
  hold: 'ON_HOLD',
  resume: 'ACTIVE',
  complete: 'COMPLETED',
  revoke: 'REVOKED',
};

@ApiTags('care-plans')
@Controller()
export class CarePlansController {
  constructor(private readonly plans: CarePlansService) {}

  @Get('care-plans')
  @ApiJoiQuery(listPlansQuery)
  list(@CurrentActor() actor: Actor, @Query(joi(listPlansQuery)) q: ListPlansQuery) {
    return this.plans.listAssigned(actor, q);
  }

  @Post('care-plans')
  @ApiJoiBody(createPlanSchema)
  create(@CurrentActor() actor: Actor, @Body(joi(createPlanSchema)) body: CreatePlanInput) {
    return this.plans.create(actor, body);
  }

  @Get('care-plans/:id')
  detail(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.plans.detail(actor, id);
  }

  @Patch('care-plans/:id')
  @ApiJoiBody(updatePlanSchema)
  update(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(updatePlanSchema)) body: UpdatePlanInput,
  ) {
    return this.plans.update(actor, id, body);
  }

  @Post('care-plans/:id/activate')
  @HttpCode(HttpStatus.OK)
  activate(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.plans.transition(actor, id, LIFECYCLE.activate);
  }

  @Post('care-plans/:id/hold')
  @HttpCode(HttpStatus.OK)
  hold(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.plans.transition(actor, id, LIFECYCLE.hold);
  }

  @Post('care-plans/:id/resume')
  @HttpCode(HttpStatus.OK)
  resume(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.plans.transition(actor, id, LIFECYCLE.resume);
  }

  @Post('care-plans/:id/complete')
  @HttpCode(HttpStatus.OK)
  complete(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.plans.transition(actor, id, LIFECYCLE.complete);
  }

  @Post('care-plans/:id/revoke')
  @HttpCode(HttpStatus.OK)
  revoke(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.plans.transition(actor, id, LIFECYCLE.revoke);
  }

  @Post('care-plans/:id/goals')
  @ApiJoiBody(addGoalSchema)
  addGoal(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(addGoalSchema)) body: AddGoalInput,
  ) {
    return this.plans.addGoal(actor, id, body);
  }

  @Patch('goals/:id')
  @ApiJoiBody(updateGoalSchema)
  updateGoal(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(updateGoalSchema)) body: UpdateGoalInput,
  ) {
    return this.plans.updateGoal(actor, id, body);
  }

  @Post('care-plans/:id/tasks')
  @ApiJoiBody(addTaskSchema)
  addTask(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(addTaskSchema)) body: AddTaskInput,
  ) {
    return this.plans.addTask(actor, id, body);
  }

  @Patch('tasks/:id')
  @ApiJoiBody(updateTaskSchema)
  updateTask(
    @CurrentActor() actor: Actor,
    @Param('id', joi(uuidParam)) id: string,
    @Body(joi(updateTaskSchema)) body: UpdateTaskInput,
  ) {
    return this.plans.updateTask(actor, id, body);
  }

  @Post('tasks/:id/complete')
  @HttpCode(HttpStatus.OK)
  completeTask(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.plans.updateTask(actor, id, { status: 'COMPLETED' });
  }

  @Get('tasks/me')
  @ApiJoiQuery(meQuery)
  myTasks(@CurrentActor() actor: Actor, @Query(joi(meQuery)) q: { organizationId?: string }) {
    return this.plans.myTasks(actor, q.organizationId);
  }

  @Get('patients/:id/care-plans')
  forPatient(@CurrentActor() actor: Actor, @Param('id', joi(uuidParam)) id: string) {
    return this.plans.listForPatient(actor, id);
  }
}
