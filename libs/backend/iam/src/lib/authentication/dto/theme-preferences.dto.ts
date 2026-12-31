import { Type } from 'class-transformer';
import { IsIn, IsObject, Matches, ValidateNested } from 'class-validator';

const presets = ['blue', 'green', 'orange', 'purple', 'red'];
const hex = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;

class PaletteDto {
  @IsIn(presets)
  baseId!: string;

  @Matches(hex)
  primary!: string;

  @Matches(hex)
  primaryLight!: string;

  @Matches(hex)
  primaryDark!: string;

  @Matches(hex)
  ripple!: string;

  @Matches(hex)
  background!: string;

  @Matches(hex)
  error!: string;
}

export class ThemeColorsDto {
  @IsIn([...presets, 'easy'])
  color!: string;

  @IsObject()
  @ValidateNested()
  @Type(() => PaletteDto)
  light!: PaletteDto;

  @IsObject()
  @ValidateNested()
  @Type(() => PaletteDto)
  dark!: PaletteDto;
}

export class ThemePreferencesDto extends ThemeColorsDto {
  @IsIn(['light', 'dark', 'system'])
  mode!: string;
}
