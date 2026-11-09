import Image from "next/image";
import logo from "../../../public/brand/eletra-logo.png";
import mark from "../../../public/brand/eletra-mark.png";

export function Logo({
  className,
  preload = false,
}: {
  className?: string;
  preload?: boolean;
}) {
  return (
    <Image
      src={logo}
      alt="Eletra Energy Solutions"
      preload={preload}
      className={className}
    />
  );
}

/** `alt=""` marca o símbolo como decorativo quando o nome da marca já está no texto ao lado. */
export function LogoMark({
  className,
  alt = "Eletra",
}: {
  className?: string;
  alt?: string;
}) {
  return <Image src={mark} alt={alt} className={className} />;
}
