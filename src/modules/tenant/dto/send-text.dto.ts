import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class V1SendTextDto {
  @IsString()
  @IsNotEmpty()
  chatId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  text: string;
}
