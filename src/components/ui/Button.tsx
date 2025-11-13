import React, { ReactNode, MouseEvent, ButtonHTMLAttributes } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "white";
  icon?: ReactNode;
  appendIcon?: boolean;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  handleClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  children?: ReactNode;
  shape?: string;
  extraClasses?: string;
  position?: string;
  opacity?: number;
  iconPosition?: string;
}

const Button: React.FC<ButtonProps> = ({
  variant = "default",
  icon,
  disabled = false,
  type = "button",
  handleClick,
  children,
  shape,
  appendIcon,
  extraClasses,
  position,
  opacity,
  iconPosition,
  ...restProps
}) => {
  const variantVals: Record<string, string> = {
    default: `
      text-white 
      bg-[#31487a] 
      transition-all duration-300 transform cursor-pointer 
      ${
        !disabled &&
        ""
      }
    `,
    white: `
      relative border border-white bg-transparent 
      cursor-pointer
      before:content-[''] before:absolute before:inset-0 before:rounded-full before:p-[1px]
      hover:border-[linear-gradient(97.73deg,_orange_0%,_#f3ba2f_50%,_#e0e0e0_100%)]
      before:opacity-0 hover:before:opacity-100 before:z-[-1] before:transition-opacity
      hover:shadow-[0_0_14px_0_#f3ba2f]
      text-white hover:text-transparent hover:bg-clip-text hover:bg-[linear-gradient(97.73deg,_orange_0%,_#f3ba2f_50%,_#e0e0e0_100%)]
      transition-all duration-300
    `,
  };

  return (
    <button
      type={type}
      className={`
        text-xs sm:text-sm md:text-base font-clash font-[400] py-2.5 px-6 rounded-full 
        disabled:cursor-not-allowed flex flex-wrap justify-center content-center
        ${variantVals[variant] || variantVals.default} 
        ${extraClasses || ""}
      `}
      onClick={handleClick}
      disabled={disabled}
      {...restProps}
    >
      {!appendIcon && icon !== undefined ? (
        <span
          className={`mt-[1px] mr-2 ${
            position ? `${position} absolute` : ""
          }`}
        >
          {icon}
        </span>
      ) : null}
      {children}
    </button>
  );
};

export default Button;
