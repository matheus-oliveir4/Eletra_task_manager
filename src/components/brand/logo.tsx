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

export function LogoMark({ className }: { className?: string }) {
  return <Image src={mark} alt="Eletra" className={className} />;
}
