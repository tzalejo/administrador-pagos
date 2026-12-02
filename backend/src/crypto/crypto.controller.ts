import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtGuard } from '../common/guards/jwt.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CryptoService } from './crypto.service';
import { CreateOperationDto } from './dto/create-operation.dto';
import { ListOperationsDto } from './dto/list-operations.dto';
import { UpdateOperationDto } from './dto/update-operation.dto';
import type { User } from '../users/user.entity';

@UseGuards(JwtGuard)
@Controller('crypto')
export class CryptoController {
  constructor(private readonly service: CryptoService) {}

  @Get('operations')
  findAll(@Query() query: ListOperationsDto, @CurrentUser() user: User) {
    return this.service.findAll(query, user);
  }

  @Post('operations')
  create(@Body() dto: CreateOperationDto, @CurrentUser() user: User) {
    return this.service.create(dto, user);
  }

  @Patch('operations/:id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOperationDto,
    @CurrentUser() user: User,
  ) {
    return this.service.update(id, dto, user);
  }

  @Delete('operations/:id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.service.remove(id, user);
  }
}
