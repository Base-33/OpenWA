import { IsNotEmpty, IsString } from 'class-validator';

export class CreateTenantApiKeyDto {
  @IsString()
  @IsNotEmpty()
  name: string;
}
